use std::io::{Read, Write};
use std::net::TcpListener;

use base64::Engine;
use tauri::{Emitter, Manager};

// ---------------------------------------------------------------------------
// OAuth loopback: mini servidor local de un solo uso que captura el `code`
// que Google devuelve al redirigir a http://127.0.0.1:<puerto>.
// El front llama a `oauth_start`, recibe el puerto, abre el navegador con ese
// redirect_uri y se queda escuchando el evento `oauth-code` / `oauth-error`.
// ---------------------------------------------------------------------------
#[tauri::command]
fn oauth_start(app: tauri::AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();

    std::thread::spawn(move || {
        if let Ok((mut stream, _)) = listener.accept() {
            let mut buf = [0u8; 8192];
            let n = stream.read(&mut buf).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]);

            let first_line = req.lines().next().unwrap_or("");
            let target = first_line.split_whitespace().nth(1).unwrap_or("");
            let query = target.split('?').nth(1).unwrap_or("");

            let mut code = String::new();
            let mut error = String::new();
            for pair in query.split('&') {
                let mut kv = pair.splitn(2, '=');
                let key = kv.next().unwrap_or("");
                let val = kv.next().unwrap_or("");
                match key {
                    "code" => code = urldecode(val),
                    "error" => error = urldecode(val),
                    _ => {}
                }
            }

            let body = "<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\">\
                <title>InventApp</title></head>\
                <body style=\"font-family:system-ui,sans-serif;text-align:center;padding:48px;background:#0f172a;color:#e2e8f0\">\
                <h2>InventApp</h2>\
                <p>Conexión con Google Drive completada.<br>\
                Ya puedes cerrar esta pestaña y volver a la aplicación.</p>\
                </body></html>";
            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.as_bytes().len(),
                body
            );
            let _ = stream.write_all(response.as_bytes());
            let _ = stream.flush();

            if !error.is_empty() {
                let _ = app.emit("oauth-error", error);
            } else {
                let _ = app.emit("oauth-code", code);
            }
        }
    });

    Ok(port)
}

fn urldecode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let h = (hex_val(bytes[i + 1]) << 4) | hex_val(bytes[i + 2]);
                out.push(h);
                i += 3;
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            c => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(c: u8) -> u8 {
    match c {
        b'0'..=b'9' => c - b'0',
        b'a'..=b'f' => c - b'a' + 10,
        b'A'..=b'F' => c - b'A' + 10,
        _ => 0,
    }
}

// ---------------------------------------------------------------------------
// Archivos: leer/escribir el snapshot y la restauración como base64.
// ---------------------------------------------------------------------------
#[tauri::command]
fn read_file_b64(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[tauri::command]
fn write_file_b64(path: String, data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| e.to_string())?;
    std::fs::write(&path, bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_file_quiet(path: String) {
    let _ = std::fs::remove_file(&path);
}

/// Carpetas donde intentar guardar una descarga, en orden de preferencia. En
/// equipos con Descargas redirigida (OneDrive, dominio) o protegida por el
/// antivirus, la primera puede no existir o no ser escribible.
fn download_candidates(app: &tauri::AppHandle) -> Vec<(&'static str, std::path::PathBuf)> {
    let p = app.path();
    let mut dirs: Vec<(&'static str, std::path::PathBuf)> = Vec::new();
    if let Ok(d) = p.download_dir() {
        dirs.push(("Descargas", d));
    }
    if let Ok(d) = p.document_dir() {
        dirs.push(("Documentos", d));
    }
    if let Ok(d) = p.desktop_dir() {
        dirs.push(("Escritorio", d));
    }
    if let Ok(d) = p.app_config_dir() {
        dirs.push(("carpeta de datos de InventApp", d));
    }
    dirs
}

/// Agrega " (2)", " (3)"… si el nombre ya está ocupado, para no chocar con un
/// archivo que el usuario tenga abierto en Excel (Windows lo mantiene bloqueado).
fn unique_path(dir: &std::path::Path, name: &str) -> std::path::PathBuf {
    let path = dir.join(name);
    if !path.exists() {
        return path;
    }
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (name.to_string(), String::new()),
    };
    for n in 2..100 {
        let candidate = dir.join(format!("{stem} ({n}){ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    path
}

/// Guarda `data` (base64) con el nombre dado en la primera carpeta escribible
/// (Descargas → Documentos → Escritorio → datos de la app) y devuelve la ruta
/// completa. Se usa para exportar plantillas/reportes, porque WebView2 ignora
/// la descarga por enlace del navegador. Registra en el log el motivo de cada
/// intento fallido y devuelve ese detalle al front.
#[tauri::command]
fn save_download(app: tauri::AppHandle, name: String, data: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| {
            log::error!("save_download: base64 inválido para '{name}': {e}");
            format!("El archivo generado no es válido: {e}")
        })?;

    let candidates = download_candidates(&app);
    if candidates.is_empty() {
        log::error!("save_download: Windows no resolvió ninguna carpeta para guardar '{name}'");
        return Err("No se pudo ubicar ninguna carpeta donde guardar el archivo".into());
    }

    let mut errors: Vec<String> = Vec::new();
    for (label, dir) in candidates {
        if let Err(e) = std::fs::create_dir_all(&dir) {
            log::warn!("save_download: no se pudo preparar {label} ({}): {e}", dir.display());
            errors.push(format!("{label}: {e}"));
            continue;
        }
        let path = unique_path(&dir, &name);
        match std::fs::write(&path, &bytes) {
            Ok(()) => {
                log::info!("save_download: '{name}' guardado en {}", path.display());
                return Ok(path.to_string_lossy().into_owned());
            }
            Err(e) => {
                log::warn!("save_download: falló en {label} ({}): {e}", path.display());
                errors.push(format!("{label}: {e}"));
            }
        }
    }

    let detail = errors.join(" | ");
    log::error!("save_download: no se pudo guardar '{name}' en ninguna carpeta. {detail}");
    Err(format!("No se pudo guardar el archivo. Intentos: {detail}"))
}

/// Carpeta donde el plugin de log escribe `inventapp.log`.
#[tauri::command]
fn log_dir(app: tauri::AppHandle) -> Result<String, String> {
    let dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Carpeta donde vive `inventapp.db` (el app_config_dir de Tauri).
#[tauri::command]
fn db_dir(app: tauri::AppHandle) -> Result<String, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // El log va primero: así queda registrado lo que hagan los demás plugins y el setup.
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([
                    // Archivo rotativo en la carpeta de logs de la app (ver el comando `log_dir`).
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir {
                        file_name: Some("inventapp".into()),
                    }),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                ])
                .level(log::LevelFilter::Info)
                // Horas en la zona del equipo (por defecto el plugin usa UTC): al cotejar
                // "falló a las 3pm" con el log, la hora local evita confusiones.
                .timezone_strategy(tauri_plugin_log::TimezoneStrategy::UseLocal)
                // ~2 MB por archivo, conservando 2 archivos rotados con la fecha en el
                // nombre (más el activo). Con KeepOne el historial se borraría al llenarse.
                .max_file_size(2_000_000)
                .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepSome(2))
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_sql::Builder::new().build())
        .setup(|app| {
            log::info!(
                "InventApp {} iniciando (lado Rust)",
                app.package_info().version
            );

            // Restauración pendiente: si hay un archivo preparado, reemplaza la
            // base ANTES de que el plugin SQL la abra.
            if let Ok(dir) = app.path().app_config_dir() {
                let staged = dir.join("inventapp.restore.db");
                if staged.exists() {
                    log::info!("Restauración pendiente: reemplazando inventapp.db");
                    let target = dir.join("inventapp.db");
                    let _ = std::fs::remove_file(dir.join("inventapp.db-wal"));
                    let _ = std::fs::remove_file(dir.join("inventapp.db-shm"));
                    if let Err(e) = std::fs::rename(&staged, &target) {
                        log::error!("No se pudo aplicar la restauración: {e}");
                    } else {
                        log::info!("Restauración aplicada correctamente");
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            oauth_start,
            read_file_b64,
            write_file_b64,
            remove_file_quiet,
            save_download,
            db_dir,
            log_dir,
            restart_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
