# InventApp — Registro de cambios

> Bitácora de cambios funcionales y técnicos. Lo más reciente arriba.

---

## 2026-08-05 — Venta con varios productos, registros de la aplicación

### Movimientos: una acción por tipo
- El botón único "Registrar Movimiento" se reemplazó por **tres botones** en el encabezado: **Entrada**, **Venta** y **Ajuste**. Cada uno abre su propio formulario; ya no hay selector de tipo dentro del modal.
- **Entrada / Ajuste** (`MovementFormModal`): un solo producto. En el ajuste se muestra la **diferencia** que se va a registrar al escribir el conteo físico.
- La **salida** pasó a llamarse **Venta** en toda la interfaz (badge del historial, filtro por tipo, reporte de Excel y su nombre de archivo, hint del dashboard). En la base el tipo sigue siendo `out`.

### Venta de varios productos
- Nuevo `SaleModal` con el **buscador estilo Inventario** (nombre, descripción, código interno, código manual, código de barras y estante), que lista hasta 8 coincidencias con precio, estante y stock, y deshabilita los productos sin existencias.
- Se pueden **agregar varios productos** a una misma venta; si se vuelve a elegir uno ya agregado, suma una unidad en lugar de repetir la línea.
- **Cantidad y descuento por línea** (sin descuento / el del producto / manual en % o COP), con el descuento del producto **precargado** si está activo. Validación por línea: cantidad > 0, stock suficiente y bloqueo si el descuento deja el precio bajo el costo.
- Resumen de la venta con subtotal, descuentos y total; el botón muestra el total a cobrar.
- El **recibo** ahora imprime **todas las líneas** con su descuento y los totales globales. El código de barras solo aparece cuando la venta es de un único producto.
- `createSale` en `movementService` valida **todas** las líneas antes de escribir (la venta no queda a medias) y registra **una salida por producto**, compartiendo la nota. Sin cambios de esquema: las líneas no quedan relacionadas entre sí, por lo que el recibo solo se imprime en el momento.

### Registros (logs)
- Se agregó **`tauri-plugin-log`**: la app de escritorio escribe `inventapp.log` en `%LOCALAPPDATA%\com.majocastrox.inventapp\logs\`, con rotación a ~2 MB conservando 2 archivos fechados además del activo, y horas en la zona del equipo.
- `src/shared/utils/log.ts` intercepta `console.error/warn/info` y los errores no capturados (`window.onerror`, `unhandledrejection`), así que todo lo que ya registraban los módulos queda en el archivo sin modificarlos.
- Se registra el **arranque** (versión, entorno, carpeta de datos y de registros), las **migraciones** que agregan o eliminan columnas, los **movimientos y ventas**, las **importaciones** y los **respaldos y restauraciones**. No se registran contraseñas ni hashes.
- Nueva sección **Configuración → Registros de la aplicación**: muestra la ruta y abre la carpeta en el explorador. Las compilaciones de release no traen devtools, así que el archivo es la única vía de diagnóstico en el equipo del usuario.

### Descargas más robustas (plantillas y reportes)
- `save_download` (Rust) ahora intenta **Descargas → Documentos → Escritorio → carpeta de datos de la app**, crea la carpeta si falta y registra en el log el motivo de cada intento fallido. Resuelve los equipos con Descargas redirigida (OneDrive/dominio) o bloqueada por el antivirus.
- Si el nombre ya está ocupado guarda `plantilla-inventario (2).xlsx` en vez de fallar contra un archivo abierto en Excel; las descargas repetidas **ya no sobrescriben**.
- Los modales de importación muestran el **motivo real** del error (permisos, carpeta inexistente, archivo bloqueado) en vez de un mensaje genérico.
- `describeError` se movió de `backupService` a `src/shared/utils/errors.ts` para reutilizarla.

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
