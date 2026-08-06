import { invoke, isTauri } from "@tauri-apps/api/core";
import { describeError } from "@/shared/utils/errors";
import { execRaw } from "@/shared/db/client";
import { loadConfig, saveConfig, type BackupConfig, type BackupSchedule } from "./backupStore";
import { uploadBackup, listBackups, deleteBackup, downloadBackup } from "./googleDrive";

const MAX_BACKUPS = 5;

/** Log con prefijo común para poder filtrar en la consola por "[respaldo]". */
function log(...args: unknown[]): void {
  console.info("[respaldo]", ...args);
}

/**
 * Ejecuta un paso registrándolo en consola; si falla, lo loguea con su contexto
 * y relanza un Error con mensaje claro (incluye el paso y la causa original).
 */
async function step<T>(label: string, fn: () => Promise<T>): Promise<T> {
  log(`→ ${label}...`);
  try {
    const result = await fn();
    log(`✓ ${label}`);
    return result;
  } catch (e) {
    console.error(`[respaldo] ✗ ${label}:`, e);
    throw new Error(`${label}: ${describeError(e)}`);
  }
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function pathIn(dir: string, file: string): string {
  const sep = dir.includes("\\") ? "\\" : "/";
  return dir.endsWith(sep) ? `${dir}${file}` : `${dir}${sep}${file}`;
}

function timestampName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `inventapp-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(
    d.getMinutes(),
  )}.db`;
}

/** Crea una copia limpia de la base en uso y la sube; conserva los últimos MAX_BACKUPS. */
export async function backupNow(): Promise<void> {
  log("Iniciando respaldo manual");

  const dir = await step("Obtener carpeta de la base de datos", () => invoke<string>("db_dir"));
  const snapshotPath = pathIn(dir, "inventapp.snapshot.db");
  log("Carpeta de datos:", dir);
  log("Ruta del snapshot:", snapshotPath);

  // VACUUM INTO exige que el archivo destino no exista.
  await step("Limpiar snapshot previo", () => invoke("remove_file_quiet", { path: snapshotPath }));
  const escaped = snapshotPath.replace(/'/g, "''");
  await step("Crear copia limpia de la base (VACUUM INTO)", () =>
    execRaw(`VACUUM INTO '${escaped}'`),
  );

  const b64 = await step("Leer el snapshot generado", () =>
    invoke<string>("read_file_b64", { path: snapshotPath }),
  );
  log(`Snapshot leído: ${b64.length} caracteres base64 (~${Math.round((b64.length * 3) / 4 / 1024)} KB)`);
  await step("Borrar el snapshot temporal", () =>
    invoke("remove_file_quiet", { path: snapshotPath }),
  );

  const name = timestampName();
  await step(`Subir respaldo a Google Drive (${name})`, () =>
    uploadBackup(name, b64ToBytes(b64)),
  );

  // Conservar solo los últimos MAX_BACKUPS (borra los más viejos).
  const files = await step("Listar respaldos existentes", () => listBackups());
  const toDelete = files.slice(MAX_BACKUPS);
  if (toDelete.length) log(`Eliminando ${toDelete.length} respaldo(s) antiguo(s)`);
  for (const f of toDelete) {
    await step(`Borrar respaldo antiguo (${f.name})`, () => deleteBackup(f.id));
  }

  await step("Guardar fecha del último respaldo", () =>
    saveConfig({ lastBackupAt: new Date().toISOString() }),
  );
  log("✓ Respaldo completado correctamente");
}

/** Descarga un respaldo, lo deja preparado y reinicia la app para reemplazar la base. */
export async function restoreBackup(id: string): Promise<void> {
  log(`Iniciando restauración del respaldo ${id}`);
  const bytes = await step("Descargar el respaldo", () => downloadBackup(id));
  const dir = await step("Obtener carpeta de la base de datos", () => invoke<string>("db_dir"));
  const stagePath = pathIn(dir, "inventapp.restore.db");
  await step("Preparar el archivo de restauración", () =>
    invoke("write_file_b64", { path: stagePath, data: bytesToB64(bytes) }),
  );
  log("✓ Restauración preparada; reiniciando la app para reemplazar la base");
  // Al reiniciar, el lado Rust intercambia el archivo preparado por la base real.
  await invoke("restart_app");
}

// --------------------------------------------------------------------------
// Programación: la app solo respalda mientras está abierta. Al abrirla se
// comprueba si ya tocaba un respaldo y, de ser así, se ejecuta.
// --------------------------------------------------------------------------

function atTime(base: Date, time: string): Date {
  const [hh, mm] = time.split(":").map((x) => parseInt(x, 10));
  const d = new Date(base);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return d;
}

/** La ocurrencia programada más reciente en o antes de `now`. */
function mostRecentOccurrence(now: Date, s: BackupSchedule): Date {
  if (s.frequency === "daily") {
    const today = atTime(now, s.time);
    if (now >= today) return today;
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return atTime(y, s.time);
  }
  if (s.frequency === "weekly") {
    const d = atTime(now, s.time);
    const diff = (now.getDay() - s.dayOfWeek + 7) % 7;
    d.setDate(now.getDate() - diff);
    if (d > now) d.setDate(d.getDate() - 7);
    return d;
  }
  // mensual
  const target = Math.min(Math.max(s.dayOfMonth, 1), 28);
  const d = atTime(now, s.time);
  d.setDate(target);
  if (d > now) {
    d.setMonth(d.getMonth() - 1);
    d.setDate(target);
  }
  return d;
}

export function isBackupDue(cfg: BackupConfig, now = new Date()): boolean {
  if (!cfg.schedule.enabled || !cfg.refreshToken) return false;
  const occ = mostRecentOccurrence(now, cfg.schedule);
  if (now < occ) return false;
  if (!cfg.lastBackupAt) return true;
  return new Date(cfg.lastBackupAt) < occ;
}

/** Próxima ocurrencia programada (para mostrarla en la UI). */
export function nextOccurrence(cfg: BackupConfig, now = new Date()): Date | null {
  const s = cfg.schedule;
  if (!s.enabled) return null;
  if (s.frequency === "daily") {
    const t = atTime(now, s.time);
    if (t > now) return t;
    const n = new Date(now);
    n.setDate(n.getDate() + 1);
    return atTime(n, s.time);
  }
  if (s.frequency === "weekly") {
    const d = atTime(now, s.time);
    const diff = (s.dayOfWeek - now.getDay() + 7) % 7;
    d.setDate(now.getDate() + diff);
    if (d <= now) d.setDate(d.getDate() + 7);
    return d;
  }
  const target = Math.min(Math.max(s.dayOfMonth, 1), 28);
  const d = atTime(now, s.time);
  d.setDate(target);
  if (d <= now) {
    d.setMonth(d.getMonth() + 1);
    d.setDate(target);
  }
  return d;
}

/** Llamado al abrir la app: respalda en silencio si el programador lo indica. */
export async function runScheduledBackupIfDue(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const cfg = await loadConfig();
    if (!isBackupDue(cfg)) return false;
    await backupNow();
    return true;
  } catch (e) {
    console.error("Respaldo automático falló:", e);
    return false;
  }
}
