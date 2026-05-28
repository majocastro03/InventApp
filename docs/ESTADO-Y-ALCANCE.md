# InventApp — Estado del proyecto y alcance

> Última actualización: 2026-05-27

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
| Productos Remanufacturados / Reparados | ⏳ Pendiente (próxima iteración) |

La primera iteración cubre **todo el alcance funcional salvo el módulo de remanufacturados**, que se difirió de común acuerdo para validar primero el diseño y la base de Productos/Inventario.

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
- [x] Campos: nombre, vendedor, dirección, teléfono
- [x] Conteo de productos por proveedor y bloqueo de borrado si está en uso

### Control de Inventario — ✅
- [x] **Entrada** manual de stock
- [x] **Salida** manual de stock (valida que haya existencias suficientes)
- [x] **Ajustes** de inventario (se ingresa el nuevo total contado y se calcula el delta)
- [x] **Historial de movimientos** con fecha, producto, tipo, cantidad (con signo), stock resultante y nota; filtrable por tipo y por producto

### Búsqueda y Organización — ✅
- [x] Búsqueda rápida de productos (por nombre, código interno, código manual o código de barras)
- [x] Buscador global en la barra superior
- [x] Filtro por categorías
- [x] Orden alfabético (por defecto)
- [x] Visualización rápida de stock y ubicación, con estado **Normal / Bajo / Crítico**

### Productos Remanufacturados / Reparados — ⏳ Pendiente
- [ ] Registro de productos remanufacturados
- [ ] Control de costo de remanufacturación
- [ ] Registro de materiales utilizados
- [ ] Registro del valor de mano de obra del empleado que realiza la reparación
- [ ] Cálculo del costo total del producto remanufacturado

---

## Decisiones técnicas

- **Stack:** Tauri 2 + Preact + TypeScript + Vite, con Tailwind CSS v4 para el tema oscuro.
- **Datos:** esquema único en **Drizzle ORM** ejecutado sobre dos motores intercambiables:
  - **SQLite nativo** (`tauri-plugin-sql`) en la app de escritorio.
  - **sql.js** (SQLite en WASM, persistido en `localStorage`) para desarrollo y vista previa en el navegador.
  - La selección es automática según el entorno (`isTauri()`); migraciones y consultas son idénticas en ambos.
- **Estado de stock:** `Normal` si la cantidad supera el mínimo; `Crítico` si cae a un 25 % o menos del mínimo; `Bajo` en el resto de casos por debajo o igual al mínimo.
- **Código interno:** se autogenera (`INV-00001`, ...) al crear un producto si no se especifica.
- **Datos de demostración:** al iniciar con la base vacía se cargan categorías, marcas, proveedores, ~10 productos y movimientos de ejemplo (`src/shared/db/seed.ts`).

## Próximos pasos sugeridos

1. **Módulo de productos remanufacturados / reparados** (única área pendiente del alcance).
2. Empaquetado del instalable y pruebas en la máquina destino (`npm run tauri build`).
3. Mejoras candidatas: reportes/exportación (CSV/PDF), alertas de reposición, edición de movimientos.
