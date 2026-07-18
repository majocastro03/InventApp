import { invoke } from "@tauri-apps/api/core";

// Configuración local de respaldos: tokens de Google + preferencias de
// programación. Vive en un JSON dentro del app_config_dir (junto a la base),
// NO dentro de la base de datos, para que el respaldo no contenga credenciales.

export type Frequency = "daily" | "weekly" | "monthly";

export interface BackupSchedule {
  enabled: boolean;
  frequency: Frequency;
  /** 0=Domingo .. 6=Sábado (para frecuencia semanal). */
  dayOfWeek: number;
  /** 1..28 (para frecuencia mensual). */
  dayOfMonth: number;
  /** "HH:MM" hora preferida. */
  time: string;
}

export interface BackupConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string | null;
  folderId: string | null;
  connectedAt: string | null;
  lastBackupAt: string | null;
  schedule: BackupSchedule;
}

const FILE = "gdrive-config.json";

export const defaultConfig: BackupConfig = {
  clientId: "",
  clientSecret: "",
  refreshToken: null,
  folderId: null,
  connectedAt: null,
  lastBackupAt: null,
  schedule: {
    enabled: false,
    frequency: "weekly",
    dayOfWeek: 0,
    dayOfMonth: 1,
    time: "20:00",
  },
};

let cache: BackupConfig | null = null;

function joinPath(dir: string, file: string): string {
  const sep = dir.includes("\\") ? "\\" : "/";
  return dir.endsWith(sep) ? `${dir}${file}` : `${dir}${sep}${file}`;
}

async function configPath(): Promise<string> {
  const dir = await invoke<string>("db_dir");
  return joinPath(dir, FILE);
}

function b64ToText(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function textToB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function loadConfig(): Promise<BackupConfig> {
  if (cache) return cache;
  try {
    const path = await configPath();
    const b64 = await invoke<string>("read_file_b64", { path });
    const parsed = JSON.parse(b64ToText(b64)) as Partial<BackupConfig>;
    cache = {
      ...defaultConfig,
      ...parsed,
      schedule: { ...defaultConfig.schedule, ...(parsed.schedule ?? {}) },
    };
  } catch {
    cache = { ...defaultConfig, schedule: { ...defaultConfig.schedule } };
  }
  return cache;
}

export async function saveConfig(patch: Partial<BackupConfig>): Promise<BackupConfig> {
  const current = await loadConfig();
  const next: BackupConfig = {
    ...current,
    ...patch,
    schedule: { ...current.schedule, ...(patch.schedule ?? {}) },
  };
  cache = next;
  const path = await configPath();
  await invoke("write_file_b64", { path, data: textToB64(JSON.stringify(next, null, 2)) });
  return next;
}
