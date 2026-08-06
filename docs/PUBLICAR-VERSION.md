# Cómo publicar una nueva versión de InventApp

Guía para generar una actualización de la app de escritorio (Windows) y distribuirla **sin que los usuarios pierdan sus datos**.

---

## 1. Sube el número de versión

Usa [versionado semántico](https://semver.org/lang/es/) `MAYOR.MENOR.PARCHE`:
- **PARCHE** (1.0.0 → 1.0.1): correcciones de errores.
- **MENOR** (1.0.0 → 1.1.0): funcionalidades nuevas compatibles.
- **MAYOR** (1.0.0 → 2.0.0): cambios grandes/incompatibles.

El número vive en **tres archivos** que deben quedar iguales. Para no hacerlo a mano hay un script:

```powershell
npm run version:bump              # solo muestra la versión actual, no escribe nada
npm run version:bump -- patch     # 1.0.0 -> 1.0.1
npm run version:bump -- minor     # 1.0.0 -> 1.1.0
npm run version:bump -- major     # 1.0.0 -> 2.0.0
npm run version:bump -- 1.2.3     # versión explícita
```

El `--` es necesario para que npm le pase el argumento al script en vez de interpretarlo él.

`scripts/bump-version.mjs` actualiza los tres archivos, se niega a bajar de versión (el instalador de Windows no actualiza hacia atrás) y avisa si los encuentra desincronizados. Al terminar imprime el nombre exacto del instalador que se va a generar.

| Archivo | Campo | Para qué sirve |
|---------|-------|----------------|
| `src-tauri/tauri.conf.json` | `"version": "X.Y.Z"` | **Fuente de verdad**: versión del instalador y de "Programas instalados" de Windows |
| `package.json` | `"version": "X.Y.Z"` | Se inyecta en build como `__APP_VERSION__` y se muestra en el pie del menú lateral |
| `src-tauri/Cargo.toml` | `version = "X.Y.Z"` | Metadata del ejecutable (visible en Propiedades del `.exe`) |

> En `Cargo.toml` el campo correcto es el de la sección `[package]`. Más abajo hay varios `version = "2"` que son de las dependencias de Tauri: cambiar uno de esos rompe el build.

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
npm run tauri build -- --bundles nsis
```

Con `--bundles nsis` se genera solo el instalador NSIS, que es el que se entrega. Sin ese parámetro se generan también el MSI y, la primera vez, Tauri descarga y ejecuta WiX, lo que hace el build bastante más lento sin ninguna ventaja.

El instalador queda en:

```
src-tauri/target/release/bundle/
  ├─ msi/    InventApp_X.Y.Z_x64_es-ES.msi        (solo con `npm run tauri build` completo)
  └─ nsis/   InventApp_X.Y.Z_x64-setup.exe        ← ESTE es el que se entrega
```

### ⚠️ No confundir el instalador con el ejecutable crudo

En `src-tauri/target/release/` queda también un `inventapp.exe`. **Ese NO es el instalador**, es el binario suelto: abre la app pero no instala nada — sin acceso directo en el menú Inicio, sin entrada en "Agregar o quitar programas", sin desinstalador, y con la advertencia de SmartScreen en **cada** ejecución.

| Archivo | Qué es |
|---------|--------|
| `target/release/inventapp.exe` | Binario suelto, "portable". **No entregar.** |
| `target/release/bundle/nsis/InventApp_X.Y.Z_x64-setup.exe` | Instalador real. **Este se entrega.** |

Si por error se entregó el binario suelto, la corrección es indolora: la ruta de la base de datos la define el `identifier` compilado en la app, no el lugar desde donde se ejecuta. Basta enviar el instalador correcto, que el usuario lo ejecute y **borre el `.exe` suelto** — sus datos aparecen tal cual. Es importante que borre el suelto: si quedan los dos, son dos programas apuntando a la misma base SQLite (se traban entre sí si se abren a la vez) y las actualizaciones futuras solo alcanzan a la copia instalada.

## 4. Distribuye e instala

Entrega el `.exe` de la carpeta `nsis/`. El usuario lo ejecuta **encima** de la instalación existente: no desinstala nada primero, y **los datos se conservan** (ver abajo).

Qué pasa del lado del usuario:

- **Debe cerrar InventApp antes de instalar.** Si la deja abierta, Windows no puede reemplazar el `.exe` en uso y la instalación falla o queda a medias. Conviene recordárselo en cada entrega.
- El instalador detecta la versión previa, la reemplaza y conserva los accesos directos.
- Verá la advertencia de **SmartScreen** ("Windows protegió su PC" → *Más información* → *Ejecutar de todas formas*), porque el instalador no está firmado digitalmente. Es esperado y no impide instalar. Evitarlo requiere un certificado de firma de código, que tiene costo anual.
- Se instala en modo `currentUser` (`%LOCALAPPDATA%\InventApp`), así que **no pide permisos de administrador** y queda disponible para el usuario de Windows que la instaló.

## 5. Deja registro de qué versión tiene el cliente

```powershell
git commit -am "chore: versión X.Y.Z"
git tag vX.Y.Z
git push --tags
```

Sin el tag, cuando el usuario reporte un error meses después no hay forma de saber qué código está corriendo ni si el problema ya está corregido.

> Para saber qué versión tiene instalada un equipo sin preguntar: la primera línea de cada sesión del log lo dice (ver [Registros (logs)](REGISTROS.md)). También aparece al pie del menú lateral de la app.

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

## ⚠️ Reglas para no romper la instalación de usuarios existentes

1. **Nunca cambies el `identifier`** en `src-tauri/tauri.conf.json` (`com.majocastrox.inventapp`). Define la carpeta de datos; si cambia, la app abriría una carpeta nueva **vacía** y parecería que se perdió todo.
2. **Nunca cambies `productName` ni `bundle.windows.nsis.installMode`.** NSIS identifica la instalación previa por esos valores: si cambian, la versión nueva se instala **en paralelo** a la vieja, cada una con su acceso directo, y el usuario no sabe cuál está abriendo.
3. **Migraciones aditivas.** Al añadir campos: agrégalos a `STATEMENTS` (CREATE TABLE) **y** a `COLUMN_ADDITIONS` en `migrate.ts` (para bases ya instaladas).
4. **Evita migraciones destructivas** salvo que sea necesario. `COLUMN_REMOVALS` elimina columnas y **borra** sus datos.
5. **No se soportan downgrades:** una vez migrada la base a una versión nueva, volver a una versión vieja puede fallar.
6. **Respaldo antes de actualizar:** sugiere al usuario exportar un respaldo desde la sección **Respaldos** por seguridad.

---

## Icono y metadata del instalador

Esto se configura una sola vez; solo hay que volver a tocarlo si cambia la marca.

### Icono

La fuente es **`app-icon.svg`** en la raíz del proyecto: un tile opaco con el fondo `#0a0e14` (el mismo `color-bg` del tema oscuro) y el gato blanco de `public/logo-white.svg`, recentrado con padding uniforme.

Para regenerar todos los tamaños en `src-tauri/icons/` (`icon.ico`, `icon.icns`, los PNG y los `Square*Logo.png`):

```powershell
npx tauri icon app-icon.svg
```

Por qué un **tile opaco** y no directamente los logos de `public/`: esos son monocromáticos con fondo transparente. Un gato blanco desaparece si el usuario tiene barra de tareas clara, y uno negro desaparece en barra oscura (el default de Windows 11). El fondo sólido hace que el icono se vea igual en cualquier tema.

> Si `tauri icon` falla con `ParsingFailed(InvalidComment(...))`, es porque algún comentario del SVG contiene `--`, que es XML inválido dentro de `<!-- -->`. El parser de Tauri es estricto con eso.

Windows cachea los iconos de forma agresiva: si después de instalar sigue apareciendo el icono viejo, es el caché del shell, no un fallo del build.

### Metadata visible para el usuario

Definida en `src-tauri/tauri.conf.json` (`bundle`) y `src-tauri/Cargo.toml` (`[package]`):

| Dónde | Valor |
|-------|-------|
| `bundle.publisher` / `copyright` | María José Romero |
| `bundle.shortDescription` / `longDescription` | Descripción en el instalador y en Propiedades del `.exe` |
| `Cargo.toml` → `description`, `authors` | Metadata del binario |
| `bundle.windows.wix.language` | `es-ES` — MSI en español |
| `bundle.windows.nsis.languages` | `["Spanish"]` + `displayLanguageSelector: false` — instalador en español, sin preguntar idioma |
| `bundle.windows.nsis.installMode` | `currentUser` — instala sin permisos de administrador |

---

## Checklist rápido de publicación

- [ ] Anotar los cambios en `docs/CAMBIOS.md`.
- [ ] `npx tsc --noEmit` sin errores.
- [ ] Probar en `npm run tauri dev`.
- [ ] `npm run version:bump -- patch` (o `minor` / `major` / versión explícita).
- [ ] `npm run tauri build -- --bundles nsis`.
- [ ] Verificar que el instalador tenga la versión correcta en el nombre.
- [ ] Tomar el `.exe` de `bundle/nsis/`, **no** el `inventapp.exe` de `target/release/`.
- [ ] `git commit` + `git tag vX.Y.Z` + `git push --tags`.
- [ ] Al enviarlo, recordarle al usuario que **cierre la app antes de instalar**.
- [ ] (Opcional) Probar el instalador sobre una instalación previa con datos, confirmando que se conservan.

---

## A futuro (opcional): actualizaciones automáticas

Tauri ofrece el **plugin updater**: la app revisa un servidor, descarga e instala la nueva versión automáticamente (con firma). No está configurado hoy. Si se quiere, se monta aparte (requiere generar claves de firma y publicar un `latest.json` + los instaladores en algún hosting).
