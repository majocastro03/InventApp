# InventApp — Registro de cambios

> Bitácora de cambios funcionales y técnicos. Lo más reciente arriba.

---

## 2026-07-17 — Descuentos, configuración de empresa, reportes y mejoras de UI

### Descuentos (productos, remanufacturados y ventas)
- **Modelo unificado de descuento** en `src/shared/utils/discount.ts`: activo/inactivo, por **porcentaje (%)** o **monto fijo (COP)**, con cálculo de precio final y validación de "no bajar del costo".
- **Productos** y **remanufacturados**: interruptor "Aplicar descuento" + tipo (% o monto). **No se permite guardar** si el descuento deja el precio de venta por debajo del costo (del costo total, en remanufacturados).
- **Movimientos de salida (venta):** opción de descuento **"Del producto"** (aplica el configurado en el producto), **"Manual"** (% o monto) o **"Sin descuento"**, con vista previa y validación contra el costo.
- El descuento/precio aplicado en una salida se **guarda como snapshot** en el movimiento (`inventory_movements`), y el **recibo** usa ese snapshot (queda fiel aunque luego cambie el precio del producto).

### Margen de ganancia
- Campo **"Margen de ganancia (%)"** con botón **Calcular** en productos y remanufacturados: calcula el precio de venta sobre el costo (`costo × (1 + %/100)`).
- El **porcentaje de ganancia se guarda** en el producto/remanufacturado.

### Configuración de la empresa
- Nueva tabla **`company`** (fila única) con datos legales/comerciales: nombre comercial, razón social, NIT + dígito de verificación (DIAN), responsabilidad tributaria, dirección, ciudad, teléfono, celular, correo, sitio web, nota legal y logo.
- Nueva pantalla **Configuración** (`/configuracion`), **solo visible para admin** (oculta en el menú y protegida por ruta para el resto).
- El **recibo de venta** toma estos datos del negocio (encabezado y pie).

### Recibo de venta (ticket)
- Rediseño del recibo de salida a **formato ticket**: encabezado del negocio, **código de barras** del código del producto, tabla Cant/Detalle/Total, subtotal/descuento/total y pie con nota legal + "¡Gracias por su compra!".
- Es un **recibo interno**, no una factura electrónica legal (sin CUFE ni numeración DIAN).

### Reportes
- **Exportar movimientos a Excel** desde un **modal** que permite elegir **rango de fechas** y **tipo** (entradas/salidas/ajustes/todos). El archivo incluye el rango en el nombre (ej. `movimientos_salidas_2026-07-01_a_2026-07-17.xlsx`).
- Utilidad reutilizable `exportToExcel` en `src/modules/imports/services/excel.ts`.

### Búsqueda y filtros
- **Filtro por inicial (A–Z)** reutilizable (`src/shared/components/AlphabetFilter.tsx`) en **todas** las secciones de listado (productos, categorías, marcas, proveedores, remanufacturados, movimientos).
- **Combobox con buscador de selección múltiple** (`MultiSelectCombobox`) para las categorías del proveedor.
- **Select con buscador de selección única** (`SearchableSelect`) para el producto en movimientos y para producto base/materiales en remanufacturados (con opción "ninguno" y opciones deshabilitables).
- Filtros de **Movimientos** y **Remanufacturados** alineados (todas las columnas con etiqueta) y corrección de la lupa desalineada.

### Validaciones de stock
- En una **salida** no se puede retirar más de lo disponible (aviso en el campo + botón bloqueado, además de la validación del servicio).
- Un producto con **stock 0** no se puede seleccionar en una **salida** (se muestra "(stock en 0)"); sí sigue disponible para **entrada** y **ajuste**.

### Otros
- **Imagen** para productos remanufacturados (columna `image` + `ImageInput` + miniatura en el listado).
- Todos los campos de moneda usan el formato COP (`CurrencyInput`, ej. `$ 20.000`), incluidos los de remanufacturados y el descuento manual de movimientos.
- **Versión de la app dinámica** en el pie del sidebar: se inyecta desde `package.json` en build (`__APP_VERSION__`), ya no está escrita a mano.
- Corrección del **logo en modo oscuro** (`public/logo-white.svg`): gato blanco sobre fondo transparente.

### Cambios de esquema (BD)
> Al cambiar el esquema se actualizaron **`schema.ts`** y **`migrate.ts`** (migración idempotente). Bases ya instaladas se actualizan sin perder datos.
- `products`: `discount_fixed`, `discount_type`, `discount_active`, `profit_percent`.
  - *Backfill único:* los productos con `discount_percent > 0` quedan con el descuento **activo** al migrar.
- `remanufactures`: `profit_percent`, `discount_active`, `discount_type`, `discount_percent`, `discount_fixed`, `image`.
- `inventory_movements`: `unit_price`, `discount_type`, `discount_value`, `final_unit_price`, `sale_total`.
- Nueva tabla `company`.

---

## Base previa
Todo el alcance funcional inicial (productos, categorías, marcas, proveedores, movimientos, remanufacturados, dashboard, auth, respaldos, importaciones) ya estaba implementado. Ver `docs/ESTADO-Y-ALCANCE.md`.
