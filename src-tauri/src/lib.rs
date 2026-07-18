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

/// Guarda `data` (base64) en la carpeta de Descargas del usuario con el nombre
/// dado y devuelve la ruta completa. Se usa para exportar plantillas/archivos,
/// porque WebView2 ignora la descarga por enlace del navegador.
#[tauri::command]
fn save_download(app: tauri::AppHandle, name: String, data: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| e.to_string())?;
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let path = dir.join(&name);
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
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
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_sql::Builder::new().build())
        .setup(|app| {
            // Restauración pendiente: si hay un archivo preparado, reemplaza la
            // base ANTES de que el plugin SQL la abra.
            if let Ok(dir) = app.path().app_config_dir() {
                let staged = dir.join("inventapp.restore.db");
                if staged.exists() {
                    let target = dir.join("inventapp.db");
                    let _ = std::fs::remove_file(dir.join("inventapp.db-wal"));
                    let _ = std::fs::remove_file(dir.join("inventapp.db-shm"));
                    let _ = std::fs::rename(&staged, &target);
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
            restart_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
