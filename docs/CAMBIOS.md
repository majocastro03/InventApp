# InventApp — Registro de cambios

> Bitácora de cambios funcionales y técnicos. Lo más reciente arriba.

---

## 2026-08-28 — v1.4.0 — Descripción del producto en todas partes y listados sin paginar

### La descripción acompaña siempre al nombre

El cliente distingue piezas casi iguales por la descripción, no por el nombre. Ahora aparece junto al nombre en todos los lugares donde se muestra un producto:

- **Recibo de venta / factura**: bajo el nombre de cada línea, tanto en la venta recién registrada como al reimprimir una anterior.
- **Movimientos**: en las tres variantes de fila (entrada/ajuste, venta de un solo producto, y cada línea al desplegar una venta de varios). El buscador de la página también busca por descripción.
- **Exportar movimientos a Excel**: nueva columna *Descripción*, después de *Producto*.
- **Modales de venta, entrada y ajuste**: en cada producto agregado al resumen (el catálogo de la izquierda ya la mostraba).
- **Dashboard**: en la lista de últimos movimientos.
- **Etiqueta imprimible** del producto (la del código de barras).
- **Remanufacturados**: en el selector de producto base y en el de materiales, en la línea "Base: …" del listado, y al elegir una pieza se precarga la descripción del material como `Nombre · descripción`. El buscador de la página también busca por la descripción del producto base.
- **Vista previa al importar productos** desde Excel: nueva columna.
- Confirmación de eliminar producto.

Detalle técnico: la descripción se lee del producto en el momento de mostrarla (igual que ya se hacía con el nombre), así que **las ventas ya registradas también la muestran al reimprimir**; no hizo falta tocar el esquema. `MovementView` gana `productDescription` y `ReceiptItem` gana `description`.

`SearchableSelect` acepta ahora un **`sublabel`** opcional por opción: se muestra atenuado bajo la etiqueta en la lista, junto al nombre en el campo cerrado, y **entra en la búsqueda** del selector.

### Los listados muestran todos los registros por defecto

- Todas las tablas arrancan **sin paginar** (lo pidió el cliente). Sobre cada tabla hay una barra con el total y un selector: **Mostrar todos** (por defecto), 10, 25, 50 o 100 por página.
- Los controles de página siguen abajo, igual que antes, pero **solo aparecen cuando la paginación está activada**.
- `usePagination` guarda ahora el tamaño de página (`PageSize = number | "all"`) y devuelve `pageSize`/`setPageSize`; nuevo componente `PageSizeBar` para la barra superior.
- Aplica a Inventario, Electrónica, Movimientos, Remanufacturados, Proveedores, Categorías, Marcas y al catálogo de los modales de venta/entrada/ajuste. La **vista previa de importación** es la excepción: arranca paginada porque un archivo puede traer miles de filas, pero tiene el mismo selector.

### Corrección

- En Inventario, al mostrar la lista completa la columna **Acciones** (ver, editar, imprimir, eliminar) quedaba fuera de la vista: el producto con el nombre, categoría o marca más largo ensanchaba la tabla más allá del contenedor y aparecía scroll horizontal. Esas columnas ahora tienen ancho tope con texto recortado (y el texto completo en el tooltip), y la columna de acciones no se encoge. Misma protección en la tabla de Movimientos.

---

## 2026-08-19 — v1.3.0 — Margen o recargo, y redondeo del precio

### Dos formas de calcular la ganancia

- El campo **Margen de ganancia (%)** calculaba `costo × (1 + %)`, que es un **recargo sobre el costo** (markup), no un margen. Ahora el formulario tiene un selector **Tipo de ganancia** con las dos lecturas:
  - **Margen de ganancia** → `costo ÷ (1 − %)`: la utilidad es ese % **del precio de venta**.
  - **Recargo sobre el costo** → `costo × (1 + %)`: la fórmula anterior, intacta.
  - Con costo $326.500 y 30 %: margen **$466.429**, recargo **$424.450**.
- El modo elegido se guarda **por producto y por remanufacturado** (nueva columna `profit_mode`), porque el porcentaje solo no dice con cuál se calculó. Al reabrir el registro se ve el mismo modo con que se hizo el precio.
- **Bases ya instaladas:** la columna se agrega con valor `'markup'`, que es como se calcularon los precios existentes. Los productos y remanufacturados **nuevos** arrancan en `'margin'`.
- El margen se limita a **0–99 %** (al 100 % el precio se iría a infinito); el recargo no tiene tope. Fuera de rango, *Calcular* avisa y no toca el precio.
- Debajo de los campos hay una **vista previa** del precio que saldría, antes de presionar *Calcular*.

### Redondeo opcional

- Casilla **Redondear el precio** con múltiplo elegible: **50, 100, 500 o 1.000**. Ej. 466.428,57 → **$466.450** al múltiplo de 50.
- Redondea siempre **hacia arriba**, para que el redondeo no deje el precio por debajo de la ganancia pedida.
- La preferencia (activo y múltiplo) se recuerda en el equipo; no es un dato del producto, así que no se guarda en la base.

### Otros

- Nuevo `src/shared/utils/pricing.ts`: `priceFromProfit`, `roundUpTo`, `marginPercentFor`, `markupPercentFor`. Producto y remanufacturado usan el mismo cálculo.
- En el **detalle del producto**, el porcentaje junto a "Utilidad por unidad" ahora se lee según el modo del producto y lo dice: "(30 % de margen)" o "(30 % sobre el costo)". Antes siempre calculaba sobre el costo.
- Los precios ya guardados **no cambian**: se guarda el precio, no la fórmula. El cálculo nuevo aplica cuando se vuelve a presionar *Calcular*.

---

## 2026-08-08 — Ventas unificadas, catálogo en entrada y ajuste, selects con buscador

### Selects con buscador

- Los selectores de **categoría, marca, proveedor y estante** pasaron de `<select>` nativo a `SearchableSelect`: se abren, se escribe para filtrar y se elige de la lista. Aplicado en el filtro de **Inventario/Electrónica**, el formulario de **producto**, el catálogo de **Venta / Entrada / Ajuste** y el filtro de **Proveedores**.
- Los selectores de listas cortas y fijas (estado de stock, tipo de movimiento, tipo de persona/documento, unidad, tipo de descuento) siguen siendo `<select>` nativo: ahí un buscador estorba más de lo que ayuda.
- `SearchableSelect` acepta ahora ids de **texto además de numéricos** (para valores libres como el estante) y busca con el mismo criterio por palabras del resto de la app.
- Nuevo `SearchableField`: `SearchableSelect` con su etiqueta, para usarlo donde iría un `Field`. La etiqueta va como `<span>` y no como `<label>` porque un `<label>` reenvía los clics y abriría y cerraría la lista.

#### La lista se sobrepone en vez de empujar
- Nuevo `DropdownPanel`: dibuja la lista con un **portal en `document.body`** y posición `fixed` calculada desde el disparador, así **se sobrepone al contenido** en lugar de correr los demás filtros hacia abajo.
- Fue necesario el portal y no un simple `absolute`: el cuerpo de los modales tiene `overflow-y-auto` y su fondo un `backdrop-blur`, que crea bloque contenedor para los elementos `fixed`. Cualquier panel dibujado dentro del árbol quedaría recortado por abajo.
- Se **reposiciona** al hacer scroll (de la ventana o de un contenedor interno, como el cuerpo del modal) y al cambiar el tamaño; se **abre hacia arriba** cuando abajo no cabe, y ajusta su alto al espacio disponible.
- Con la lista abierta, **Escape la cierra a ella** y no al modal que la contiene.
- `SearchableSelect` y `MultiSelectCombobox` (las categorías del proveedor) comparten ahora este panel, así que los dos se comportan igual.

### Descripción en el listado y búsqueda por palabras

- El listado de **Inventario** (y el de **Electrónica**, que comparte pantalla) tiene columna **Descripción**, recortada a un ancho fijo y con el texto completo en el tooltip.
- Nuevo `src/shared/utils/search.ts`: el término se parte en palabras y **todos** los campos del producto (nombre, descripción, código interno, código manual, código de barras y estante) se buscan como **un solo texto**. Así un término puede repartirse entre el nombre y la descripción: "manguera hidráulica 3/4" encuentra el producto llamado "Manguera hidráulica" cuya descripción dice "3/4 pulgada", que antes no aparecía porque cada campo se comparaba por separado. El orden de las palabras no importa.
- El mismo criterio se aplica en el catálogo de **Venta, Entrada y Ajuste** (`ProductCatalog`), así que los tres buscan igual que Inventario.

### Ventas unificadas

#### Una venta, varios productos
- Nueva tabla **`sales`** (nota, subtotal, descuento, total, fecha) y columna **`inventory_movements.sale_id`**. Cada salida de stock queda asociada a su venta en vez de quedar suelta.
- `createSale` crea primero la cabecera y luego las salidas ya asociadas. Devuelve el `saleId`.
- Número de venta visible **`VTA-00001`**, derivado del id (`saleCode()` en `schema.ts`, no se guarda como columna).
- En **Movimientos**, las ventas de varios productos se muestran como **una sola fila desplegable** con su número, el total de unidades, el **total en dinero** y la nota; al abrirla aparece una subfila por producto con su cantidad, stock resultante, precio unitario y descuento aplicado. Las de un solo producto se ven como una fila normal.
- Nueva columna **Total** en la tabla y botón de **recibo** en cada venta: **se puede reimprimir el recibo de cualquier venta**, reconstruido con el snapshot de precios y descuentos guardado en cada línea (no con los precios actuales). Antes solo se podía imprimir en el momento.
- El buscador también encuentra por número de venta; los filtros de tipo, fecha y letra funcionan sobre la venta completa.
- El reporte de Excel agrega la columna **N° venta**, para amarrar cada salida con su venta.

#### Migración de los datos existentes (producción)
- La migración es **idempotente y no destructiva**: solo crea la tabla, agrega la columna y el índice si faltan.
- `src/shared/db/backfill.ts` **reconstruye las ventas históricas**: agrupa las salidas sin `sale_id` que comparten la **misma nota** y se escribieron **dentro de 2 segundos** una de otra, sin repetir producto (una venta nunca repite producto). Corre una sola vez al arrancar; después no vuelve a encontrar nada porque las ventas nuevas ya nacen con su cabecera.
- Los totales de esas ventas reconstruidas salen del snapshot que ya tenía cada salida (`unit_price`, `sale_total`). Las salidas anteriores a que existiera ese snapshot quedan en 0, que es lo que hay en la base.
- Al restaurar un respaldo viejo la app se reinicia, así que la migración y la reconstrucción se aplican también sobre él.

### Catálogo compartido en Entrada y Ajuste
- El panel de **filtros + tabla** que estrenó la venta se extrajo a `ProductCatalog` (`src/modules/inventory-movements/components/ProductCatalog.tsx`): buscador por nombre/descripción/códigos/estante, botón *Solo con stock*, filtros avanzados (categoría, marca, estante, estado y rango de precio), contador "Mostrando X de Y", *Limpiar filtros* y tabla paginada con **Código · Producto · Stock · Precio**.
- **Entrada** y **Ajuste** (`MovementFormModal`) ahora usan ese mismo catálogo en lugar del selector de un solo producto, y pasan a ser **de varios productos**: se agregan desde la tabla y cada línea tiene su contador (± y campo), con el stock actual, la diferencia que se registrará y el stock en que queda.
  - En la **entrada** el campo son las unidades que ingresan; volver a tocar un producto ya agregado suma una unidad.
  - En el **ajuste** el campo es el **total contado** y arranca en el stock actual del producto.
  - Al pie: nota común a todas las líneas y resumen con el **total que ingresa** / la **diferencia neta**.
- A diferencia de la venta, aquí **no** se ocultan ni bloquean los productos sin stock (hay que poder ingresar o contar un producto en cero).
- `movementService.createMovements` reemplaza a `createMovement`: valida **todas** las líneas antes de escribir y registra un movimiento por producto, compartiendo la nota.

### Corrección: la hora de los movimientos salía corrida

- SQLite guarda `CURRENT_TIMESTAMP` en **UTC** y sin marca de zona (`"YYYY-MM-DD HH:MM:SS"`). Al parsearlo, el navegador lo tomaba como hora local y toda fecha registrada se mostraba **5 horas adelantada** (una venta de las 11:46 a. m. aparecía como 4:46 p. m.).
- `src/shared/utils/format.ts` incorpora `parseAppDate`, que marca esas fechas como UTC antes de convertirlas a hora local; `formatDate` y `formatDateTime` la usan. Las fechas de solo día (`"YYYY-MM-DD"`, como la de ingreso) siguen tratándose como locales. **También quedan corregidos los registros ya guardados.**
- Nuevo `localDay()` para filtrar y agrupar por **día local**: filtro *Desde/Hasta* de Movimientos, rango del reporte de Excel, contador de "movimientos de hoy" y gráfica semanal del dashboard. Antes usaban el día en UTC, así que un movimiento después de las 7 p. m. contaba para el día siguiente.
- `todayISO()` devuelve el día local (afecta también la fecha de ingreso que traen precargada los formularios de producto y remanufacturado).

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
