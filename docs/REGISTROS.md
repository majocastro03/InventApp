# Registros (logs) de InventApp

La app de escritorio escribe un archivo de texto con lo que va pasando: errores y acciones importantes. Sirve para **entrar al equipo de un usuario y averiguar por qué algo falló**, sin depender de que la persona recuerde el mensaje que vio.

Es la única vía de diagnóstico en un equipo instalado: las compilaciones de release **no traen consola de desarrollador**.

---

## Dónde está

```
%LOCALAPPDATA%\com.majocastrox.inventapp\logs\inventapp.log
```

O escrito completo: `C:\Users\<usuario>\AppData\Local\com.majocastrox.inventapp\logs\inventapp.log`

La forma rápida de llegar, ya en el equipo: **Configuración → Registros de la aplicación → Abrir carpeta de registros**. Esa pantalla muestra la ruta exacta (se puede copiar) y abre la carpeta en el explorador.

El archivo se abre con cualquier editor de texto (Notepad, VS Code). No hace falta cerrar la app para leerlo.

### No confundir con las otras carpetas

| Qué | Dónde |
|-----|-------|
| Registros (`inventapp.log`) | `%LOCALAPPDATA%\com.majocastrox.inventapp\logs\` |
| Base de datos (`inventapp.db`) | `%APPDATA%\com.majocastrox.inventapp\` (Roaming) |
| Programa instalado | `%LOCALAPPDATA%\InventApp\` |

Al actualizar, el instalador solo reemplaza el ejecutable de la tercera: **registros y datos se conservan**.

> Son **por usuario de Windows**. Si el error lo vio otra persona en ese mismo equipo, su log está en el perfil de ella, no en el tuyo.

---

## Cómo se lee

Cada línea tiene esta forma:

```
[fecha][hora][NIVEL][origen] mensaje
```

Ejemplos reales:

```
[2026-08-05][14:30:10][INFO][inventapp_lib] InventApp 1.1.0 iniciando (lado Rust)
[2026-08-05][14:30:12][INFO][webview:...] ===== InventApp v1.1.0 · escritorio (Tauri) · Mozilla/5.0 ... =====
[2026-08-05][14:30:12][INFO][webview:...] Carpeta de datos: C:\Users\ana\AppData\Roaming\com.majocastrox.inventapp
[2026-08-05][14:31:02][WARN][inventapp_lib] save_download: falló en Descargas (C:\Users\ana\Downloads\plantilla-inventario.xlsx): Access is denied. (os error 5)
[2026-08-05][14:31:02][INFO][inventapp_lib] save_download: 'plantilla-inventario.xlsx' guardado en C:\Users\ana\Documents\plantilla-inventario.xlsx
```

- **Hora:** en la zona horaria del equipo (no UTC).
- **Nivel:** `INFO` es actividad normal, `WARN` algo que no salió bien pero se pudo continuar, `ERROR` una falla.
- **Origen:** `inventapp_lib` = lado Rust; `webview:...` = lado de la interfaz. Lo que sigue a `webview:` es la ubicación en el código y **se puede ignorar**; lo que importa es el mensaje.

La **primera línea de cada sesión** indica la versión instalada y las carpetas de datos y registros. Con eso se sabe qué build está corriendo ese equipo sin preguntar nada.

---

## Qué se registra

- **Arranque:** versión, entorno, carpeta de datos y de registros.
- **Base de datos:** migraciones que agregan o eliminan columnas.
- **Inventario:** entradas, ajustes y ventas (líneas y total).
- **Importaciones:** resultado y nombre del archivo.
- **Respaldos y restauraciones:** paso por paso, con el motivo si alguno falla.
- **Descargas** de plantillas y reportes: dónde se guardó o por qué no se pudo.
- **Todos los errores**, incluidos los que antes solo se veían en la consola, y los no capturados.

### Qué NO se registra

Contraseñas, hashes y volcados completos de datos. El archivo queda en el equipo del usuario, así que se limita a lo necesario para diagnosticar.

---

## Tamaño

Cada archivo crece hasta ~2 MB. Al llenarse se archiva con la fecha en el nombre y se conservan los **2 más recientes** además del activo:

```
inventapp.log                          ← el que se está escribiendo
inventapp_2026-08-05_14-30-00.log      ← archivados (los 2 más recientes)
inventapp_2026-07-28_09-12-41.log
```

En el peor caso son ~6 MB en total; no crece sin control ni hay que limpiarlo a mano.

---

## Receta: un usuario reporta una falla

1. Pedirle la **hora aproximada** y qué estaba haciendo.
2. En el equipo: **Configuración → Registros de la aplicación → Abrir carpeta de registros**.
3. Abrir `inventapp.log` e ir al final (es cronológico).
4. Buscar la hora reportada y leer las líneas `WARN` / `ERROR` cercanas.
5. Confirmar arriba, en la línea de arranque de esa sesión, **qué versión** tiene instalada — a veces la falla ya está corregida en una versión más nueva.
6. Si hay que compartirlo, el archivo se copia y se envía tal cual.

---

## Cómo funciona por dentro

- **`tauri-plugin-log`** (Rust) escribe el archivo, rota por tamaño y agrega fecha, hora y nivel. Se configura en `src-tauri/src/lib.rs`; el permiso `log:default` está en `src-tauri/capabilities/default.json`.
- **`src/shared/utils/log.ts`** es el lado de la interfaz. Expone `logInfo` / `logWarn` / `logError`, y su `installLogging()` (llamado una vez en `src/main.tsx`) **intercepta `console.error/warn/info`** más `window.onerror` y `unhandledrejection`. Por eso los `catch` que ya existían en los módulos quedan en el archivo sin haber tenido que modificarlos: basta seguir usando `console.error` como siempre.
- Desde Rust se escribe con `log::info!` / `log::warn!` / `log::error!`.
- El comando `log_dir` devuelve la carpeta, y es lo que usa la pantalla de Configuración.

### Al agregar código nuevo

No hay nada especial que hacer: un `console.error(err)` en un `catch` ya termina en el log. Para dejar rastro de una acción exitosa que valga la pena auditar, `logInfo("[venta] ...")` con un prefijo entre corchetes, como hacen los módulos de ventas, importaciones y respaldos (facilita buscar dentro del archivo).

---

## Desarrollo

| Cómo se corre | Registros |
|---------------|-----------|
| `npm run tauri dev` | Sí, en la **misma ruta** que en producción (sirve para probar antes de empaquetar) |
| `npm run dev` (navegador) | No se genera archivo; los mensajes quedan en la consola del navegador |
