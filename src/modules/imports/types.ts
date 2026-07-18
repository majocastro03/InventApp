import type { RawRow } from "./services/excel";

export type RowStatus = "new" | "duplicate" | "error";

/** Una fila ya analizada: lista para mostrar en la vista previa e importar. */
export interface AnalyzedRow {
  /** Número de fila de datos (1 = primera fila bajo el encabezado). */
  rowNumber: number;
  /** Valores a mostrar en la tabla de vista previa, alineados a `previewColumns`. */
  display: string[];
  status: RowStatus;
  /** Motivo del error o nota del duplicado. */
  message?: string;
  /** Datos validados; presente solo cuando `status === "new"`. */
  payload?: unknown;
}

export interface ImportResult {
  inserted: number;
  duplicates: number;
  errors: number;
  createdCategories?: number;
  createdBrands?: number;
  createdSuppliers?: number;
}

/** Define cómo importar una entidad concreta (productos, categorías, proveedores). */
export interface EntityImporter {
  key: string;
  /** Etiqueta en plural para títulos y mensajes (p. ej. "Productos"). */
  label: string;
  /** Nombre de la hoja en la plantilla combinada (p. ej. "Productos"). */
  sheetName: string;
  /** Base del nombre del archivo de plantilla (p. ej. "productos"). */
  fileBase: string;
  /** Texto de ayuda mostrado en el modal. */
  description: string;
  templateHeaders: string[];
  templateExample: (string | number)[];
  /** Encabezados de las columnas mostradas en la vista previa. */
  previewColumns: string[];
  /** Valida y detecta duplicados sobre las filas crudas del archivo. */
  analyze: (rows: RawRow[]) => Promise<AnalyzedRow[]>;
  /** Inserta las filas nuevas; ignora duplicados y errores. */
  commit: (rows: AnalyzedRow[]) => Promise<ImportResult>;
}
