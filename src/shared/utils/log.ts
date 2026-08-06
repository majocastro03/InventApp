import { invoke, isTauri } from "@tauri-apps/api/core";
import { describeError } from "./errors";

/**
 * Registro de la aplicación.
 *
 * En la app de escritorio escribe en `inventapp.log` (carpeta de logs de la app,
 * ver `openLogFolder`) a través de `tauri-plugin-log`, con rotación por tamaño.
 * En el navegador (dev) solo queda en la consola.
 *
 * `installLogging()` intercepta `console.error/warn/info` una sola vez, así que
 * todos los `catch` que ya existen en los módulos terminan en el archivo sin
 * tener que tocarlos.
 *
 * Nunca registrar contraseñas, hashes ni volcados completos de datos: el archivo
 * queda en el equipo del usuario.
 */

type Level = "info" | "warn" | "error";

/** Métodos originales, capturados ANTES de interceptar la consola (evita recursión). */
const raw = {
  info: console.info.bind(console),
  warn: console.warn.bind(console),
  error: console.error.bind(console),
};

type LogPlugin = typeof import("@tauri-apps/plugin-log");

let plugin: LogPlugin | null = null;
let loading: Promise<void> | null = null;

/** Carga perezosa del plugin: en el navegador no existe y no se debe importar. */
function ensurePlugin(): Promise<void> {
  if (!loading) {
    loading = import("@tauri-apps/plugin-log")
      .then((m) => {
        plugin = m;
      })
      .catch(() => {
        plugin = null;
      });
  }
  return loading;
}

/** Tope por línea: un error con stack gigante no debe inflar el archivo. */
const MAX_LINE = 4000;

/** Como `describeError`, pero incluyendo el stack: el archivo sí lo necesita. */
function describeValue(v: unknown): string {
  if (v instanceof Error) {
    return v.stack ? `${v.name}: ${v.message}\n${v.stack}` : `${v.name}: ${v.message}`;
  }
  return describeError(v);
}

/** Une los argumentos de una llamada de consola en un solo mensaje recortado. */
function describe(...args: unknown[]): string {
  const text = args.map(describeValue).join(" ");
  return text.length > MAX_LINE ? `${text.slice(0, MAX_LINE)}… (recortado)` : text;
}

/**
 * Escribe en el archivo. Deliberadamente NO usa `console.*` en caso de error:
 * si el plugin falla se pierde la línea, pero no se entra en un ciclo infinito.
 */
function write(level: Level, message: string): void {
  if (!isTauri()) return;
  void ensurePlugin().then(() => {
    try {
      void plugin?.[level](message).catch(() => {});
    } catch {
      /* sin reintento: el log nunca debe romper la app */
    }
  });
}

export function logInfo(...args: unknown[]): void {
  raw.info(...args);
  write("info", describe(...args));
}

export function logWarn(...args: unknown[]): void {
  raw.warn(...args);
  write("warn", describe(...args));
}

export function logError(...args: unknown[]): void {
  raw.error(...args);
  write("error", describe(...args));
}

let installed = false;

/** Redirige la consola y los errores no capturados al archivo de log. Idempotente. */
export function installLogging(): void {
  if (installed) return;
  installed = true;

  console.error = (...args: unknown[]) => {
    raw.error(...args);
    write("error", describe(...args));
  };
  console.warn = (...args: unknown[]) => {
    raw.warn(...args);
    write("warn", describe(...args));
  };
  console.info = (...args: unknown[]) => {
    raw.info(...args);
    write("info", describe(...args));
  };

  window.addEventListener("error", (e) => {
    const detail = e.error ? describeValue(e.error) : `${e.message} (${e.filename}:${e.lineno})`;
    write("error", `Error no capturado: ${detail}`);
  });

  window.addEventListener("unhandledrejection", (e) => {
    write("error", `Promesa rechazada sin capturar: ${describeValue(e.reason)}`);
  });
}

/**
 * Primera línea de cada sesión: versión, entorno y rutas. Es lo que permite saber
 * qué build tiene un equipo con solo abrir el log.
 */
export async function logStartup(): Promise<void> {
  const entorno = isTauri() ? "escritorio (Tauri)" : "navegador (dev)";
  logInfo(`===== InventApp v${__APP_VERSION__} · ${entorno} · ${navigator.userAgent} =====`);
  if (!isTauri()) return;
  try {
    const [dataDir, logsDir] = await Promise.all([
      invoke<string>("db_dir"),
      invoke<string>("log_dir"),
    ]);
    logInfo(`Carpeta de datos: ${dataDir}`);
    logInfo(`Carpeta de registros: ${logsDir}`);
  } catch (e) {
    logWarn("No se pudieron resolver las carpetas de datos/registros:", e);
  }
}

/** Ruta de la carpeta donde queda `inventapp.log` (solo escritorio). */
export function logDirPath(): Promise<string> {
  return invoke<string>("log_dir");
}

/** Abre la carpeta de registros en el explorador de archivos. */
export async function openLogFolder(): Promise<void> {
  const dir = await logDirPath();
  const { openPath } = await import("@tauri-apps/plugin-opener");
  await openPath(dir);
}
