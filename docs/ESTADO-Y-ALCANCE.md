# InventApp — Estado del proyecto y alcance

> Última actualización: 2026-06-11
>
> Ver también: [`CAMBIOS.md`](./CAMBIOS.md) (registro de cambios) y [`PUBLICAR-VERSION.md`](./PUBLICAR-VERSION.md) (cómo publicar una nueva versión).

## Objetivo

Desarrollar un **módulo de inventario para un taller de maquinaria pesada** como **aplicación de escritorio para Windows**, enfocado en el control de productos, la organización del inventario y los movimientos básicos de stock.

## Resumen del estado

| Área | Estado |
|------|--------|
| Gestión de Productos | ✅ Implementado |
| Gestión de Categorías | ✅ Implementado |
| Gestión de Marcas | ✅ Implementado |
| Gestión de Proveedores | ✅ Implementado |
| Control de Inventario (entrada/salida/ajuste + historial) | ✅ Implementado |
| Búsqueda y Organización | ✅ Implementado |
| Dashboard / resumen general | ✅ Implementado (adicional) |
| Productos Remanufacturados / Reparados | ✅ Implementado |

Con el módulo de remanufacturados, la aplicación cubre **todo el alcance funcional planteado**. Los remanufacturados se registran como una sección independiente con su propio costo total (materiales + mano de obra); los materiales se anotan solo como costo y **no** descuentan del stock del inventario.

---

## Alcance detallado

### Gestión de Productos — ✅
- [x] Crear, editar y eliminar productos
- [x] Creación mediante **código manual** (campo `manualCode`)
- [x] Creación mediante **código de barras** (campo `barcode`; compatible con lector USB, que actúa como teclado)
- [x] **Impresión de código interno** para identificación: etiqueta imprimible con el código y un **código de barras (Code 39) generado** + nombre, estante y precio
- [x] Campos: nombre, marca, categoría, precio, costo, cantidad disponible, ubicación por estante, fecha de ingreso, proveedor asociado
- [x] Productos identificables **solo por nombre** (el código de barras no es obligatorio)
- [x] Extra: **stock mínimo** por producto para calcular el estado de existencias

### Gestión de Categorías — ✅
- [x] Crear, editar y eliminar categorías
- [x] Conteo de productos por categoría y bloqueo de borrado si está en uso

### Gestión de Marcas — ✅
- [x] Crear, editar y eliminar marcas
- [x] Conteo de productos por marca y bloqueo de borrado si está en uso

### Gestión de Proveedores — ✅
- [x] Crear, editar y eliminar proveedores
- [x] Campos: nombre/razón social (único obligatorio), **tipo de persona** (natural/jurídica), documento **NIT o cédula**, dirección, teléfono, celular y correo
- [x] Para NIT se calcula automáticamente el **dígito de verificación** (fórmula DIAN), mostrado en un campo de solo lectura y guardado en BD
- [x] Teléfono y celular **numéricos** y opcionales (teléfono 6–10 dígitos; celular 10 dígitos); correo con formato validado
- [x] Conteo de productos por proveedor y bloqueo de borrado si está en uso

### Control de Inventario — ✅
- [x] Tres acciones independientes en el encabezado de Movimientos: **Entrada**, **Venta** y **Ajuste** (cada una con su propio formulario)
- [x] **Entrada** manual de stock
- [x] **Venta** (salida de stock) con buscador de productos estilo Inventario y **varios productos por venta**: cantidad y descuento por línea (sin descuento / el del producto / manual), totales de la venta y recibo imprimible con todas las líneas
- [x] **Ajustes** de inventario (se ingresa el nuevo total contado y se calcula el delta)
- [x] **Historial de movimientos** con fecha, producto, tipo, cantidad (con signo), stock resultante y nota; filtrable por tipo y por producto

### Búsqueda y Organización — ✅
- [x] Búsqueda rápida de productos (por nombre, código interno, código manual, código de barras o estante)
- [x] Buscador global en la barra superior
- [x] Orden alfabético (por defecto)
- [x] Visualización rápida de stock y ubicación, con estado **Normal / Bajo / Crítico**
- [x] **Filtros en todos los módulos de listado** (componentes compartidos `FilterBar` + `SearchInput`, con contador "Mostrando X de Y" y botón *Limpiar filtros*):
  - **Inventario:** búsqueda, categoría, marca, proveedor, estado de stock y rango de precio.
  - **Movimientos:** búsqueda (producto/nota), tipo y rango de fechas.
  - **Categorías / Marcas:** búsqueda y filtro por uso (con/sin productos).
  - **Proveedores:** búsqueda (nombre, documento, correo, teléfono, dirección), tipo de persona, tipo de documento y uso.
  - **Remanufacturados:** búsqueda, estado, empleado y rango de fechas.

### Productos Remanufacturados / Reparados — ✅
- [x] Registro de productos remanufacturados (sección independiente, con estado **En proceso / Terminado**)
- [x] Control de costo de remanufacturación
- [x] Registro de materiales utilizados (desde el inventario **o** como material manual de texto libre; solo registro de costo, no descuenta stock)
- [x] Registro del valor de mano de obra del empleado que realiza la reparación
- [x] Cálculo automático del costo total del producto remanufacturado (materiales + mano de obra)
- [x] Extra: producto base opcional, precio de venta y búsqueda por nombre/empleado/producto base

---

## Decisiones técnicas

- **Stack:** Tauri 2 + Preact + TypeScript + Vite, con Tailwind CSS v4.
- **Temas claro/oscuro:** alternables desde el Topbar (ícono sol/luna). Los colores se definen como tokens CSS (`--color-*`) en `src/styles/global.css`; el tema claro se aplica con `html[data-theme="light"]` y la preferencia se guarda en `localStorage`. Oscuro por defecto. Las superficies de hover/sutiles usan tokens semánticos (`bg-hover`, `bg-subtle`, `bg-strong`) para que se adapten al tema (`src/shared/theme/ThemeContext.tsx`).
- **Datos:** esquema único en **Drizzle ORM** ejecutado sobre dos motores intercambiables:
  - **SQLite nativo** (`tauri-plugin-sql`) en la app de escritorio.
  - **sql.js** (SQLite en WASM, persistido en `localStorage`) para desarrollo y vista previa en el navegador.
  - La selección es automática según el entorno (`isTauri()`); migraciones y consultas son idénticas en ambos.
- **Estado de stock:** `Normal` si la cantidad supera el mínimo; `Crítico` si cae a un 25 % o menos del mínimo; `Bajo` en el resto de casos por debajo o igual al mínimo.
- **Código interno:** se autogenera (`INV-00001`, ...) al crear un producto si no se especifica.
- **Autenticación:** pantalla de login al iniciar. La sesión se guarda en `localStorage`; las contraseñas se almacenan como **hash SHA-256** (`src/shared/utils/hash.ts`). Al arrancar con la base vacía se crea un único usuario administrador por defecto (`admin` / `admin`) en `src/shared/db/seed.ts`. Los demás usuarios se crean manualmente en la tabla `users` (ver README para generar el hash).
- **Sin datos de demostración:** la base arranca vacía salvo por el usuario administrador; el inventario se carga desde la propia aplicación.
- **Registros (logs):** en escritorio se escribe `inventapp.log` vía `tauri-plugin-log` en `%LOCALAPPDATA%\com.majocastrox.inventapp\logs\`, con rotación a ~2 MB conservando 2 archivos fechados además del activo, y horas en la zona del equipo. `src/shared/utils/log.ts` intercepta `console.error/warn/info` y los errores no capturados, así que todo lo que ya registraban los módulos queda en el archivo; se accede desde **Configuración → Registros de la aplicación**. Los release no traen devtools, por lo que el archivo es la única vía de diagnóstico en el equipo del usuario. No se registran contraseñas ni hashes. Detalle en [Registros (logs)](REGISTROS.md).

## Próximos pasos sugeridos

1. Empaquetado del instalable y pruebas en la máquina destino (`npm run tauri build`).
2. Mejoras candidatas: reportes/exportación (CSV/PDF), alertas de reposición, edición de movimientos.
3. Sobre remanufacturados: opción de imprimir etiqueta/hoja de costos y, si se requiere, volcar el producto terminado al inventario vendible.
