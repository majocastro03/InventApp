import { invoke } from "@tauri-apps/api/core";
import { fetch } from "@tauri-apps/plugin-http";
import { openUrl } from "@tauri-apps/plugin-opener";
import { once } from "@tauri-apps/api/event";
import { loadConfig, saveConfig } from "./backupStore";

// Acceso a Google Drive vía REST. Usamos el permiso `drive.file`: la app solo
// ve y administra los archivos que ella misma creó.

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_NAME = "InventApp - Respaldos";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

export interface DriveFile {
  id: string;
  name: string;
  createdTime: string;
  size?: string;
}

let accessToken: string | null = null;
let accessExpiry = 0;

/** Log con prefijo común para filtrar en consola por "[drive]". */
function log(...args: unknown[]): void {
  console.info("[drive]", ...args);
}

function form(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

/** Login OAuth: abre el navegador, captura el código vía loopback y obtiene los tokens. */
export async function connect(clientId: string, clientSecret: string): Promise<void> {
  const port = await invoke<number>("oauth_start");
  const redirectUri = `http://127.0.0.1:${port}`;

  const codePromise = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Se agotó el tiempo de espera para la autorización")),
      180_000,
    );
    void once<string>("oauth-code", (e) => {
      clearTimeout(timer);
      if (e.payload) resolve(e.payload);
      else reject(new Error("No se recibió el código de autorización"));
    });
    void once<string>("oauth-error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Google rechazó la autorización: ${e.payload}`));
    });
  });

  const authUrl =
    `${AUTH_URL}?` +
    form({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      prompt: "consent",
    });

  await openUrl(authUrl);
  const code = await codePromise;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Error al intercambiar el código (${res.status}): ${await res.text()}`);
  }
  const tok = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
  if (!tok.refresh_token) {
    throw new Error(
      "Google no devolvió un token de actualización. Revoca el acceso de InventApp en tu cuenta de Google y vuelve a conectar.",
    );
  }
  accessToken = tok.access_token;
  accessExpiry = Date.now() + (tok.expires_in - 60) * 1000;
  await saveConfig({
    clientId,
    clientSecret,
    refreshToken: tok.refresh_token,
    connectedAt: new Date().toISOString(),
  });
}

export async function disconnect(): Promise<void> {
  accessToken = null;
  accessExpiry = 0;
  await saveConfig({ refreshToken: null, connectedAt: null, folderId: null });
}

async function getAccessToken(): Promise<string> {
  if (accessToken && Date.now() < accessExpiry) {
    log("Usando token de acceso en caché");
    return accessToken;
  }
  const cfg = await loadConfig();
  if (!cfg.refreshToken) throw new Error("No hay conexión con Google Drive");
  log("Renovando token de acceso con el refresh_token...");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error("[drive] ✗ Renovación de token falló:", res.status, detail);
    throw new Error(
      `No se pudo renovar el acceso (${res.status}): ${detail}. Vuelve a conectar Google Drive.`,
    );
  }
  const tok = (await res.json()) as { access_token: string; expires_in: number };
  accessToken = tok.access_token;
  accessExpiry = Date.now() + (tok.expires_in - 60) * 1000;
  log("Token de acceso renovado correctamente");
  return accessToken;
}

async function authHeaders(): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await getAccessToken()}` };
}

/** Devuelve el id de la carpeta de respaldos, buscándola o creándola si hace falta. */
async function ensureFolder(): Promise<string> {
  const cfg = await loadConfig();
  const headers = await authHeaders();

  if (cfg.folderId) {
    log("Verificando carpeta guardada:", cfg.folderId);
    const r = await fetch(`${DRIVE}/files/${cfg.folderId}?fields=id,trashed`, { headers });
    if (r.ok) {
      const f = (await r.json()) as { id: string; trashed: boolean };
      if (!f.trashed) {
        log("Carpeta existente reutilizada");
        return cfg.folderId;
      }
      log("La carpeta guardada está en la papelera; se buscará/creará otra");
    } else {
      log(`La carpeta guardada no es accesible (${r.status}); se buscará/creará otra`);
    }
  }

  log("Buscando la carpeta de respaldos por nombre...");
  const q = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const sr = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name)&spaces=drive`, { headers });
  if (sr.ok) {
    const data = (await sr.json()) as { files?: { id: string }[] };
    if (data.files?.length) {
      log("Carpeta encontrada por nombre:", data.files[0].id);
      await saveConfig({ folderId: data.files[0].id });
      return data.files[0].id;
    }
  } else {
    console.error("[drive] ✗ Búsqueda de carpeta falló:", sr.status, await sr.text());
  }

  log("Creando la carpeta de respaldos en Drive...");
  const cr = await fetch(`${DRIVE}/files?fields=id`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  if (!cr.ok) {
    const detail = await cr.text();
    console.error("[drive] ✗ Creación de carpeta falló:", cr.status, detail);
    throw new Error(`No se pudo crear la carpeta en Drive (${cr.status}): ${detail}`);
  }
  const folder = (await cr.json()) as { id: string };
  log("Carpeta creada:", folder.id);
  await saveConfig({ folderId: folder.id });
  return folder.id;
}

export async function uploadBackup(name: string, bytes: Uint8Array): Promise<void> {
  const folderId = await ensureFolder();
  const headers = await authHeaders();
  const boundary = "inventapp" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: [folderId] });
  const enc = new TextEncoder();
  const pre = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
  );
  const post = enc.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(pre.length + bytes.length + post.length);
  body.set(pre, 0);
  body.set(bytes, pre.length);
  body.set(post, pre.length + bytes.length);

  log(`Subiendo "${name}" (${Math.round(body.length / 1024)} KB) a la carpeta ${folderId}...`);
  const res = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { ...headers, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error("[drive] ✗ Subida falló:", res.status, detail);
    throw new Error(`Falló la subida a Drive (${res.status}): ${detail}`);
  }
  const out = (await res.json()) as { id?: string };
  log("Subida correcta, id del archivo:", out.id);
}

export async function listBackups(): Promise<DriveFile[]> {
  const folderId = await ensureFolder();
  const headers = await authHeaders();
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const orderBy = encodeURIComponent("createdTime desc");
  const res = await fetch(
    `${DRIVE}/files?q=${q}&orderBy=${orderBy}&fields=files(id,name,createdTime,size)&spaces=drive`,
    { headers },
  );
  if (!res.ok) throw new Error(`No se pudieron listar los respaldos (${res.status})`);
  const data = (await res.json()) as { files?: DriveFile[] };
  return data.files ?? [];
}

export async function deleteBackup(id: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`${DRIVE}/files/${id}`, { method: "DELETE", headers });
  if (!res.ok && res.status !== 404) throw new Error(`No se pudo borrar el respaldo (${res.status})`);
}

export async function downloadBackup(id: string): Promise<Uint8Array> {
  const headers = await authHeaders();
  const res = await fetch(`${DRIVE}/files/${id}?alt=media`, { headers });
  if (!res.ok) throw new Error(`No se pudo descargar el respaldo (${res.status})`);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}
