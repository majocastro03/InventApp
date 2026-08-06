/**
 * Convierte cualquier cosa lanzada (Error, string devuelto por un comando de
 * Rust, objeto) en texto legible y corto, apto para mostrar en un toast.
 * Para el archivo de log se usa una versión más detallada (ver `log.ts`).
 */
export function describeError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
