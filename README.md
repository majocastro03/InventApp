# InventApp

Aplicación de **escritorio para Windows** (Tauri) que implementa un **módulo de inventario para un taller de maquinaria pesada**: control de productos, catálogos (categorías, marcas, proveedores) y movimientos de stock (entradas, salidas y ajustes), con una interfaz oscura tipo panel de control.

---

## Stack tecnológico

| Capa | Tecnología | Versión |
|------|------------|---------|
| Shell de escritorio | [Tauri](https://tauri.app) | 2 |
| UI | [Preact](https://preactjs.com) | ^10.25 |
| Lenguaje | TypeScript | ~5.6 |
| Bundler / dev server | [Vite](https://vite.dev) | ^6 |
| Estilos | [Tailwind CSS](https://tailwindcss.com) | ^4.3 |
| Rutas | preact-iso | ^2.12 |
| Iconos | lucide-preact | ^1.16 |
| ORM / esquema | [Drizzle ORM](https://orm.drizzle.team) | ^0.45 |
| SQLite (escritorio) | @tauri-apps/plugin-sql | ^2.4 |
| SQLite (navegador, dev) | sql.js | ^1.14 |

### Persistencia de datos

El acceso a datos está escrito una sola vez con Drizzle ORM y corre sobre **dos executors** intercambiables (`src/shared/db/exec.ts`):

- **App de escritorio (Tauri):** SQLite nativo en un archivo `inventapp.db` vía `tauri-plugin-sql`.
- **Navegador (modo dev/preview):** SQLite en memoria con `sql.js`, persistido en `localStorage`.

La detección es automática (`isTauri()`), por lo que el mismo código y las mismas migraciones funcionan en ambos entornos.

---

## Requisitos

### Para desarrollo en navegador (`npm run dev`)
- **Windows 10/11**
- **Node.js** ≥ 18 (probado con **20.19.6**) y **npm** 10

### Para la app de escritorio (`npm run tauri dev` / `build`)
Además de lo anterior:
- **Rust** (toolchain `stable`, host **MSVC**) — instalable con [rustup](https://rustup.rs)
- **Microsoft C++ Build Tools** (incluidas en Visual Studio 2022 con la carga de trabajo *Desktop development with C++*)
- **WebView2 Runtime** (preinstalado en Windows 11)

---

## Instalación

```powershell
npm install
```

---

## Ejecutar en modo desarrollo

### Opción A — En el navegador (rápido, sin compilar Rust)

```powershell
npm run dev
```

Abre **http://localhost:1420**. Arranca en segundos y usa `sql.js`; los datos quedan en el `localStorage` del navegador. Ideal para iterar sobre la interfaz y probar el CRUD.

### Opción B — Como app de escritorio (SQLite nativo)

```powershell
npm run tauri dev
```

Abre la ventana nativa de InventApp. La **primera compilación de Rust tarda varios minutos**; las siguientes son rápidas. El frontend mantiene recarga en caliente. Los datos se guardan en un archivo SQLite real.

---

## Acceso y usuarios

La aplicación pide **iniciar sesión** al arrancar. En la primera ejecución (base vacía) se crea un único usuario administrador:

| Usuario | Contraseña |
|---------|------------|
| `admin` | `admin`    |

Las contraseñas se guardan como **hash SHA-256** en la tabla `users`. Para crear usuarios adicionales de forma manual (p. ej. desde DBeaver), inserta una fila con el hash de la contraseña en lugar del texto plano. El hash de una contraseña se obtiene en PowerShell así:

```powershell
# Hash SHA-256 de la contraseña "miClave" (en minúsculas, sin saltos de línea)
$bytes = [Text.Encoding]::UTF8.GetBytes("miClave")
-join ([Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString("x2") })
```

```sql
-- role admitido: 'admin' o 'user'
INSERT INTO users (username, password, name, role)
VALUES ('jperez', '<hash-sha256>', 'Juan Pérez', 'user');
```

> El hash SHA-256 de `admin` es `8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918`.

---

## Generar el instalable

```powershell
npm run tauri build -- --bundles nsis
```

El instalador queda en `src-tauri/target/release/bundle/nsis/InventApp_X.Y.Z_x64-setup.exe`. Ese es el archivo que se entrega — **no** el `inventapp.exe` suelto de `src-tauri/target/release/`, que es el binario sin instalador.

Para publicar una versión nueva a un usuario que ya tiene la app instalada, seguir [Cómo publicar una nueva versión](docs/PUBLICAR-VERSION.md).

---

## Diagnóstico en un equipo instalado (registros)

La app de escritorio escribe un log con los errores y las acciones importantes. Es la única forma de averiguar por qué algo falló en el equipo de un usuario, porque los release no traen consola de desarrollador:

```
%LOCALAPPDATA%\com.majocastrox.inventapp\logs\inventapp.log
```

En el equipo se llega en dos clics desde **Configuración → Registros de la aplicación → Abrir carpeta de registros**. Detalle completo (formato de las líneas, qué se registra, rotación y cómo rastrear una falla reportada) en [Registros (logs)](docs/REGISTROS.md).

---

## Otros scripts

| Script | Acción |
|--------|--------|
| `npm run build` | Typecheck (`tsc`) + build de producción del frontend |
| `npm run preview` | Sirve el build de producción del frontend |
| `npm run version:bump` | Muestra la versión actual; con `-- patch` / `minor` / `major` / `X.Y.Z` la sube en los 3 archivos |
| `npx tsc --noEmit` | Verificación de tipos |
| `npx tauri icon app-icon.svg` | Regenera los iconos de `src-tauri/icons/` desde el logo |

---

## Estructura del proyecto

```
src/
  app/
    router.tsx          # rutas (preact-iso)
    nav.tsx             # ítems del menú lateral
  modules/
    dashboard/          # resumen general
    products/           # productos / inventario (pages, components, services, types)
    categories/         # CRUD de categorías
    brands/             # CRUD de marcas
    suppliers/          # CRUD de proveedores
    inventory-movements/# entradas, salidas, ajustes e historial
    remanufactures/     # productos remanufacturados / reparados (costo de materiales + mano de obra)
    auth/               # login y servicio de usuarios
  shared/
    components/         # UI primitives (Card, Button, Modal, Badge, etc.)
    layouts/            # AppShell, Sidebar, Topbar
    auth/               # AuthContext (sesión + useAuth)
    hooks/              # useAsync
    utils/              # formato (COP, fechas), estado de stock, cn, hash (SHA-256)
    db/
      schema.ts         # esquema Drizzle (fuente de verdad + tipos)
      client.ts         # instancia Drizzle + initDb()
      exec.ts           # executors SQLite (Tauri / sql.js)
      migrate.ts        # migraciones (DDL idempotente)
      seed.ts           # usuario administrador por defecto (admin / admin)
  styles/global.css     # Tailwind + tokens de tema claro/oscuro
src-tauri/              # proyecto Rust de Tauri (plugin SQL, config, permisos)
docs/                   # documentación del proyecto
```

---

## Documentación

- [Estado del proyecto y alcance](docs/ESTADO-Y-ALCANCE.md)
- [Cómo publicar una nueva versión](docs/PUBLICAR-VERSION.md) — generar el instalador, versionado, actualizar una instalación existente sin perder datos
- [Respaldos en Google Drive](docs/RESPALDOS-GOOGLE-DRIVE.md)
- [Registros (logs)](docs/REGISTROS.md) — dónde queda el log, cómo leerlo y cómo rastrear una falla en el equipo de un usuario
- [Registro de cambios](docs/CAMBIOS.md)
