# Cómo publicar una nueva versión de InventApp

Guía para generar una actualización de la app de escritorio (Windows) y distribuirla **sin que los usuarios pierdan sus datos**.

---

## 1. Sube el número de versión (en los 3 archivos)

El número de versión debe quedar **igual** en los tres archivos. Usa [versionado semántico](https://semver.org/lang/es/) `MAYOR.MENOR.PARCHE`:
- **PARCHE** (0.1.0 → 0.1.1): correcciones de errores.
- **MENOR** (0.1.0 → 0.2.0): funcionalidades nuevas compatibles.
- **MAYOR** (0.1.0 → 1.0.0): cambios grandes/incompatibles.

| Archivo | Campo |
|---------|-------|
| `package.json` | `"version": "X.Y.Z"` |
| `src-tauri/tauri.conf.json` | `"version": "X.Y.Z"` |
| `src-tauri/Cargo.toml` | `version = "X.Y.Z"` |

> La versión que se muestra en el pie del menú lateral sale de `package.json` (se inyecta en build como `__APP_VERSION__`). La versión "oficial" del instalador y de "Programas instalados" de Windows sale de `tauri.conf.json`. Por eso deben coincidir.

## 2. Verifica que compile

```powershell
npx tsc --noEmit
npm run build
```

Y prueba la app antes de empaquetar:

```powershell
npm run tauri dev
```

## 3. Genera el instalable

```powershell
npm run tauri build
```

El instalador queda en:

```
src-tauri/target/release/bundle/
  ├─ msi/    InventApp_X.Y.Z_x64_en-US.msi
  └─ nsis/   InventApp_X.Y.Z_x64-setup.exe
```

## 4. Distribuye e instala

- Entrega el `.msi` o el `.exe` (setup) al usuario.
- El usuario lo ejecuta **encima** de la instalación existente. Se reemplaza el programa; **los datos se conservan** (ver abajo).

---

## ¿Por qué NO se pierden los datos al actualizar?

- La base de datos (SQLite `inventapp.db`) se guarda en la carpeta de datos del usuario:
  **`%APPDATA%\com.majocastrox.inventapp\`** — separada de donde se instala el programa.
- El instalador reemplaza el **ejecutable**, no esa carpeta. Al desinstalar/reinstalar/actualizar, los datos permanecen.
- Al abrir la nueva versión, `initDb()` ejecuta **migraciones idempotentes** (`src/shared/db/migrate.ts`):
  - `CREATE TABLE IF NOT EXISTS ...` (crea tablas nuevas si faltan).
  - `ALTER TABLE ... ADD COLUMN ...` solo si la columna **no existe** (agrega campos nuevos sin borrar datos).

Por eso, cada vez que se cambia el esquema hay que actualizar **ambos**: `schema.ts` (tipos) y `migrate.ts` (DDL idempotente).

---

## ⚠️ Reglas para no romper los datos de usuarios existentes

1. **Nunca cambies el `identifier`** en `src-tauri/tauri.conf.json` (`com.majocastrox.inventapp`). Define la carpeta de datos; si cambia, la app abriría una carpeta nueva **vacía** y parecería que se perdió todo.
2. **Migraciones aditivas.** Al añadir campos: agrégalos a `STATEMENTS` (CREATE TABLE) **y** a `COLUMN_ADDITIONS` en `migrate.ts` (para bases ya instaladas).
3. **Evita migraciones destructivas** salvo que sea necesario. `COLUMN_REMOVALS` elimina columnas y **borra** sus datos.
4. **No se soportan downgrades:** una vez migrada la base a una versión nueva, volver a una versión vieja puede fallar.
5. **Respaldo antes de actualizar:** sugiere al usuario exportar un respaldo desde la sección **Respaldos** por seguridad.

---

## Checklist rápido de publicación

- [ ] Subir versión en `package.json`, `tauri.conf.json` y `Cargo.toml` (mismo número).
- [ ] Anotar los cambios en `docs/CAMBIOS.md`.
- [ ] `npx tsc --noEmit` sin errores.
- [ ] Probar en `npm run tauri dev`.
- [ ] `npm run tauri build`.
- [ ] Verificar que el instalador tenga la versión correcta en el nombre.
- [ ] (Opcional) Probar el instalador sobre una instalación previa con datos, confirmando que se conservan.

---

## A futuro (opcional): actualizaciones automáticas

Tauri ofrece el **plugin updater**: la app revisa un servidor, descarga e instala la nueva versión automáticamente (con firma). No está configurado hoy. Si se quiere, se monta aparte (requiere generar claves de firma y publicar un `latest.json` + los instaladores en algún hosting).
