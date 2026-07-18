import * as XLSX from "xlsx";
import { invoke, isTauri } from "@tauri-apps/api/core";

/** Fila cruda leída de la hoja: encabezado (texto de la 1ª fila) → valor de celda. */
export type RawRow = Record<string, unknown>;

/**
 * Lee la primera hoja de un archivo Excel/CSV y devuelve un arreglo de objetos,
 * usando la primera fila como encabezados. Las celdas de fecha llegan como `Date`
 * y las numéricas como `number` (no como texto formateado).
 */
export async function parseSpreadsheet(file: File): Promise<RawRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true });
  const sheetName = wb.SheetNames[0];
  const sheet = sheetName ? wb.Sheets[sheetName] : null;
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: "", raw: true });
}

/**
 * Lee TODAS las hojas de un libro y devuelve un mapa `nombre de hoja → filas`.
 * Las claves se normalizan (sin tildes, minúsculas) para poder emparejarlas con
 * el nombre esperado de cada entidad sin importar mayúsculas ni acentos.
 */
export async function parseWorkbookSheets(file: File): Promise<Map<string, RawRow[]>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true });
  const result = new Map<string, RawRow[]>();
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, { defval: "", raw: true });
    result.set(normKey(name), rows);
  }
  return result;
}

/** Una hoja de la plantilla combinada: nombre, encabezados y fila de ejemplo. */
export interface TemplateSheet {
  name: string;
  headers: string[];
  example: (string | number)[];
}

/**
 * Genera y descarga una plantilla `.xlsx` con varias hojas (una por entidad),
 * cada una con sus encabezados y una fila de ejemplo. Mismo comportamiento que
 * `downloadTemplate` (navegador vs. escritorio/Tauri).
 */
export async function downloadCombinedTemplate(
  fileBase: string,
  sheets: TemplateSheet[],
): Promise<string | void> {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.headers, s.example]);
    ws["!cols"] = s.headers.map((h) => ({ wch: Math.max(14, h.length + 2) }));
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }

  const filename = `plantilla-${fileBase}.xlsx`;

  if (isTauri()) {
    const b64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" }) as string;
    return invoke<string>("save_download", { name: filename, data: b64 });
  }

  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, filename);
}

/**
 * Genera y descarga una plantilla `.xlsx` con encabezados y una fila de ejemplo.
 * - En el navegador: descarga normal vía Blob + enlace temporal.
 * - En la app de escritorio (Tauri): la guarda en la carpeta de Descargas con un
 *   comando de Rust (WebView2 ignora la descarga por enlace) y devuelve la ruta
 *   para mostrarla en una confirmación.
 */
export async function downloadTemplate(
  fileBase: string,
  headers: string[],
  example: (string | number)[],
): Promise<string | void> {
  const ws = XLSX.utils.aoa_to_sheet([headers, example]);
  // Anchos de columna cómodos para que los encabezados no queden cortados.
  ws["!cols"] = headers.map((h) => ({ wch: Math.max(14, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Plantilla");

  const filename = `plantilla-${fileBase}.xlsx`;

  if (isTauri()) {
    const b64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" }) as string;
    return invoke<string>("save_download", { name: filename, data: b64 });
  }

  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, filename);
}

/**
 * Genera y descarga un `.xlsx` con datos: una fila de encabezados + las filas dadas.
 * Mismo comportamiento navegador/escritorio que `downloadTemplate`. Devuelve la ruta
 * guardada en Tauri (para mostrarla) o void en el navegador.
 */
export async function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
): Promise<string | void> {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws["!cols"] = headers.map((h, i) => {
    const widest = rows.reduce((max, r) => Math.max(max, String(r[i] ?? "").length), h.length);
    return { wch: Math.min(48, Math.max(12, widest + 2)) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  const name = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;

  if (isTauri()) {
    const b64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" }) as string;
    return invoke<string>("save_download", { name, data: b64 });
  }

  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, name);
}

/** Dispara la descarga de un Blob como archivo con el nombre dado. */
function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Normaliza un encabezado/nombre de hoja para comparar sin importar mayúsculas, tildes ni espacios. */
export function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Devuelve una función de acceso a la fila por nombre de columna, tolerante a
 * mayúsculas, tildes y espacios. Acepta varios alias (devuelve el primero que exista).
 */
export function rowGetter(raw: RawRow): (...names: string[]) => unknown {
  const map = new Map<string, unknown>();
  for (const key of Object.keys(raw)) map.set(normKey(key), raw[key]);
  return (...names: string[]) => {
    for (const name of names) {
      const v = map.get(normKey(name));
      if (v !== undefined && v !== "") return v;
    }
    return "";
  };
}

/** Convierte un valor de celda en texto recortado. */
export function text(v: unknown): string {
  return String(v ?? "").trim();
}

/** Solo dígitos (para teléfonos, documentos, etc.). */
export function digits(v: unknown): string {
  return text(v).replace(/\D/g, "");
}

/**
 * Interpreta un monto que puede venir como número o como texto en formato
 * colombiano/estadounidense ("1.000.000", "1,250.50", "$ 1.250,50", etc.).
 * `ok: false` indica que había texto pero no era un número válido.
 * Una celda vacía se considera válida con valor 0.
 */
export function parseAmount(v: unknown): { ok: boolean; value: number } {
  if (typeof v === "number") return { ok: Number.isFinite(v), value: v };
  let s = String(v ?? "").trim();
  if (!s) return { ok: true, value: 0 };
  s = s.replace(/[^0-9.,-]/g, "");
  if (!s) return { ok: false, value: 0 };

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  const lastSep = Math.max(lastDot, lastComma);
  if (lastSep >= 0) {
    const decimals = s.length - lastSep - 1;
    // 1-2 dígitos tras el último separador ⇒ es el separador decimal.
    if (decimals >= 1 && decimals <= 2) {
      const intPart = s.slice(0, lastSep).replace(/[.,]/g, "");
      const decPart = s.slice(lastSep + 1);
      s = `${intPart}.${decPart}`;
    } else {
      // Todos los separadores son de miles.
      s = s.replace(/[.,]/g, "");
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, value: 0 };
}

function pad2(n: string | number): string {
  return String(n).padStart(2, "0");
}

/**
 * Normaliza una fecha a `yyyy-mm-dd`. Acepta objetos `Date`, "yyyy-mm-dd",
 * "dd/mm/yyyy" y "dd-mm-yyyy". Si no reconoce el formato, devuelve el texto tal cual
 * (la columna es de texto libre). Vacío ⇒ null.
 */
export function parseDateValue(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
  }
  const s = String(v).trim();
  if (!s) return null;

  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;

  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${pad2(m[2])}-${pad2(m[1])}`;
  }
  return s;
}
