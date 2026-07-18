# Respaldos en Google Drive — Client ID y Client Secret

InventApp guarda copias de seguridad de la base de datos en **tu** Google Drive. Para eso
necesita unas credenciales OAuth (**Client ID** y **Client Secret**) que se crean **una vez**
en Google Cloud y se pegan en la pantalla **Respaldos** de la app.

- Las credenciales las ingresa el usuario en la app (no vienen dentro del programa).
- Se guardan localmente en `gdrive-config.json` (en la carpeta de datos de la app), **no** dentro de la base de datos.
- El permiso solicitado es `drive.file`: la app **solo** ve y administra los archivos que ella misma crea (no toca el resto de tu Drive).
- Solo funciona en la **app de escritorio** (o con `npm run tauri dev`), no en modo navegador.

> ⚠️ El cliente OAuth debe ser de tipo **"App de escritorio"** (Desktop app). La app usa una
> redirección local con puerto dinámico (`http://127.0.0.1:<puerto>`), que Google solo admite
> con ese tipo de cliente. Un cliente de tipo "Aplicación web" **no** funcionará con este flujo.

---

## A. Recuperar las credenciales de un proyecto que ya creaste

Si ya hiciste los pasos antes pero perdiste el Client ID y/o el Secret:

1. Entra a **[Google Cloud Console](https://console.cloud.google.com/)** con **la misma cuenta** de Google.
2. Arriba a la izquierda, **selecciona el proyecto** que habías creado.
3. Menú ☰ → **APIs y servicios** → **Credenciales**.
4. En la sección **"ID de cliente de OAuth 2.0"**, haz clic en el nombre de tu cliente (el de tipo *App de escritorio*).
5. En el panel de detalle:
   - El **Client ID** siempre está visible: cópialo (termina en `.apps.googleusercontent.com`).
   - El **Client Secret**:
     - Si aparece completo, cópialo (empieza por `GOCSPX-`).
     - Botón **"Descargar JSON"**: ábrelo y busca `client_secret` — ahí está.
6. **Si el secret aparece oculto y no puedes verlo ni descargarlo** (clientes creados recientemente lo ocultan tras la creación):
   - Usa **"Agregar secreto"** si el botón está disponible, **o**
   - Lo más simple: crea un **cliente nuevo** (ver sección B, paso 5) y usa ese Client ID + Secret. Puedes borrar el cliente viejo.

> No hay forma de "ver" un secret ya oculto; si no puedes recuperarlo, crear un cliente nuevo toma un minuto.

---

## B. Crear todo desde cero (referencia)

Solo si empiezas de cero o necesitas rehacerlo.

1. **Proyecto:** [Google Cloud Console](https://console.cloud.google.com/) → selector de proyecto (arriba) → **Proyecto nuevo** → ponle un nombre (ej. *InventApp*) → **Crear**.
2. **Habilitar la API de Drive:** ☰ → **APIs y servicios** → **Biblioteca** → busca **"Google Drive API"** → **Habilitar**.
3. **Pantalla de consentimiento de OAuth:** ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo** → **Crear**.
   - Nombre de la app, tu correo de asistencia y de contacto → **Guardar y continuar**.
   - **Permisos (scopes):** puedes dejarlo vacío aquí (la app pide el scope al conectar) → **Guardar y continuar**.
   - **Usuarios de prueba:** agrega **tu propio correo de Google** (importante mientras la app esté en modo "Prueba") → **Guardar y continuar**.
4. Ve a **Credenciales** → **+ Crear credenciales** → **ID de cliente de OAuth**.
5. **Tipo de aplicación: "App de escritorio"** → nombre (ej. *InventApp escritorio*) → **Crear**.
6. Copia el **Client ID** y el **Client Secret** que aparecen (o **Descargar JSON**). Guárdalos bien.

---

## C. Conectar en InventApp

1. Abre la app de escritorio → sección **Respaldos** (menú lateral).
2. En **"Conexión con Google Drive"**, pega el **Client ID** y el **Client Secret**.
3. Clic en **Conectar Google Drive**: se abre el navegador → inicia sesión y **acepta** los permisos.
4. Al volver, debe decir **Conectado**. Ya puedes **Respaldar ahora** y programar respaldos automáticos.

---

## D. Notas importantes

- 🔴 **Refresh token de 7 días en modo "Prueba":** si la pantalla de consentimiento está en estado
  **"Prueba/Testing"**, Google **expira el acceso a los 7 días** y tocará reconectar. Para evitarlo,
  ve a **Pantalla de consentimiento de OAuth** y cambia el estado a **"En producción"**
  (**Publicar app**). Con el scope `drive.file` **no** se requiere verificación de Google, así que
  publicar es inmediato.
- El scope `drive.file` es de acceso mínimo: la app no puede leer archivos que no haya creado ella.
- Cada usuario/equipo usa **su propia** cuenta y credenciales; los respaldos van a **su** Drive.
- Se conservan los **últimos 5 respaldos** en la carpeta *"InventApp - Respaldos"*.

---

## E. Solución de problemas

| Síntoma | Causa probable | Solución |
|--------|----------------|----------|
| Conecta pero al respaldar falla con **403 `SERVICE_DISABLED`** ("Google Drive API has not been used… or it is disabled") | La **Google Drive API** no está habilitada en el proyecto | **APIs y servicios → Biblioteca → "Google Drive API" → Habilitar** (proyecto correcto seleccionado). Espera 1–3 min y reintenta. |
| "Google no devolvió un token de actualización" | Ya habías autorizado antes y Google no reenvía el `refresh_token` | En tu cuenta Google → **Seguridad → Apps de terceros / Accesos**, **revoca** InventApp y vuelve a **Conectar**. |
| El acceso deja de funcionar a la semana | App en estado "Prueba" (refresh token de 7 días) | Publica la app **"En producción"** (sección D). |
| "acceso denegado" / `access_denied` al autorizar | Tu correo no está como **usuario de prueba** (si sigue en modo prueba) | Agrégalo en **Usuarios de prueba**, o publica la app. |
| No conecta y el cliente es "Aplicación web" | Tipo de cliente incorrecto | Crea uno de tipo **App de escritorio** (sección B, paso 5). |
| "Respaldos disponible solo en la app de escritorio" | Estás en modo navegador (`npm run dev`) | Úsalo en la app instalada o con `npm run tauri dev`. |

---

## Dónde está esto en el código (referencia técnica)

- `src/modules/backups/services/googleDrive.ts` — flujo OAuth (loopback), scope `drive.file`, subida/listado/descarga.
- `src/modules/backups/services/backupStore.ts` — guarda las credenciales y el `refresh_token` en `gdrive-config.json`.
- `src/modules/backups/pages/RespaldosPage.tsx` — pantalla donde se pegan las credenciales y se gestiona todo.
- Comando Rust `oauth_start` (en `src-tauri/`) — abre el servidor loopback que captura el código de autorización.
