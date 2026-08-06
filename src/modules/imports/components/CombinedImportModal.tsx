import { useRef, useState } from "preact/hooks";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { useToast } from "@/shared/components/ui/Toast";
import { describeError } from "@/shared/utils/errors";
import { logInfo } from "@/shared/utils/log";
import { parseWorkbookSheets, downloadCombinedTemplate, normKey } from "../services/excel";
import { combinedImporters } from "../importers";
import type { AnalyzedRow, EntityImporter, ImportResult, RowStatus } from "../types";
import { ImportPreviewTable } from "./ImportPreviewTable";

interface CombinedImportModalProps {
  open: boolean;
  onClose: () => void;
  /** Se llama tras una importación exitosa (recarga los datos del dashboard). */
  onImported: () => void;
}

/** Base del nombre del archivo de la plantilla combinada. */
const FILE_BASE = "inventario-completo";

/** Sección analizada de una entidad dentro del libro. */
interface Section {
  importer: EntityImporter;
  /** Filas analizadas, o null si la hoja no estaba en el archivo. */
  rows: AnalyzedRow[] | null;
}

function countBy(rows: AnalyzedRow[], status: RowStatus): number {
  return rows.filter((r) => r.status === status).length;
}

export function CombinedImportModal({ open, onClose, onImported }: CombinedImportModalProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [sections, setSections] = useState<Section[] | null>(null);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setFileName("");
    setSections(null);
    setAnalyzing(false);
    setImporting(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const close = () => {
    if (importing) return;
    reset();
    onClose();
  };

  const onPick = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSections(null);
    setAnalyzing(true);
    try {
      const sheets = await parseWorkbookSheets(file);
      const analyzed: Section[] = [];
      for (const importer of combinedImporters) {
        const rows = sheets.get(normKey(importer.sheetName));
        if (rows && rows.length > 0) {
          analyzed.push({ importer, rows: await importer.analyze(rows) });
        } else {
          analyzed.push({ importer, rows: null });
        }
      }
      if (analyzed.every((s) => s.rows === null)) {
        toast.error(
          'No se encontraron hojas con datos. Usa la plantilla (hojas "Categorías", "Marcas", "Proveedores", "Productos").',
        );
        setAnalyzing(false);
        return;
      }
      setSections(analyzed);
    } catch (err) {
      console.error(err);
      toast.error("No se pudo leer el archivo. Verifica que sea un Excel (.xlsx) válido.");
    } finally {
      setAnalyzing(false);
    }
  };

  const totalNew = sections?.reduce((sum, s) => sum + (s.rows ? countBy(s.rows, "new") : 0), 0) ?? 0;

  const doImport = async () => {
    if (!sections) return;
    setImporting(true);
    try {
      const results: { importer: EntityImporter; res: ImportResult }[] = [];
      // Se importan en orden (dependencias primero) para vincular bien los productos.
      for (const s of sections) {
        if (!s.rows) continue;
        if (countBy(s.rows, "new") === 0) continue;
        results.push({ importer: s.importer, res: await s.importer.commit(s.rows) });
      }

      const insertedParts = results
        .filter((r) => r.res.inserted > 0)
        .map((r) => `${r.res.inserted} ${r.importer.label.toLowerCase()}`);
      const totalInserted = results.reduce((sum, r) => sum + r.res.inserted, 0);

      if (totalInserted === 0) {
        logInfo("[importación] no había filas nuevas para importar");
        toast.success("No había filas nuevas para importar");
      } else {
        logInfo(`[importación] completa: ${insertedParts.join(" · ")}`);
        toast.success(`Importación completa: ${insertedParts.join(" · ")}`);
      }
      onImported();
      reset();
      onClose();
    } catch (err) {
      console.error("Importación combinada fallida:", err);
      toast.error(`Ocurrió un error durante la importación: ${describeError(err)}`);
      setImporting(false);
    }
  };

  const onDownloadTemplate = async () => {
    try {
      const savedPath = await downloadCombinedTemplate(
        FILE_BASE,
        combinedImporters.map((imp) => ({
          name: imp.sheetName,
          headers: imp.templateHeaders,
          example: imp.templateExample,
        })),
      );
      if (savedPath) toast.success(`Plantilla guardada en: ${savedPath}`);
    } catch (err) {
      // El motivo real (permisos, carpeta inexistente, archivo abierto en Excel) va
      // al toast y al log: en un equipo instalado no hay consola para consultarlo.
      console.error("Descarga de plantilla combinada fallida:", err);
      toast.error(`No se pudo descargar la plantilla: ${describeError(err)}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Importar inventario completo"
      subtitle="Una sola plantilla con categorías, marcas, proveedores y productos"
      size="xl"
      footer={
        sections ? (
          <>
            <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={importing}>
              Elegir otro archivo
            </Button>
            <Button onClick={doImport} disabled={importing || totalNew === 0}>
              {importing ? "Importando..." : `Importar ${totalNew} nuevo(s)`}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={close}>
            Cerrar
          </Button>
        )
      }
    >
      <input ref={inputRef} type="file" accept=".xlsx,.xls" class="hidden" onChange={onPick} />

      <div class="flex flex-col gap-5">
        <p class="text-sm text-muted">
          Descarga la plantilla y llena una hoja por cada tipo de dato. Las categorías, marcas y proveedores
          que indiquen los productos se crean automáticamente si no existen. Las filas repetidas o ya existentes
          se omiten.
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={onDownloadTemplate}>
            <Download size={16} />
            Descargar plantilla
          </Button>
          <Button variant="primary" onClick={() => inputRef.current?.click()}>
            <UploadCloud size={16} />
            Seleccionar archivo
          </Button>
          {fileName ? (
            <span class="inline-flex items-center gap-1.5 text-sm text-muted">
              <FileSpreadsheet size={15} class="text-faint" />
              {fileName}
            </span>
          ) : null}
        </div>

        {analyzing ? (
          <p class="text-sm text-muted">Analizando archivo...</p>
        ) : sections ? (
          <div class="flex flex-col gap-6">
            {sections.map((s) => (
              <SectionPreview key={s.importer.key} section={s} />
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/** Vista previa de una entidad: cabecera con conteos y tabla de filas. */
function SectionPreview({ section }: { section: Section }) {
  const { importer, rows } = section;

  if (!rows) {
    return (
      <div class="flex flex-col gap-2">
        <h3 class="text-sm font-semibold text-fg">{importer.label}</h3>
        <p class="text-xs text-faint">
          No se encontró la hoja "{importer.sheetName}" en el archivo (se omite).
        </p>
      </div>
    );
  }

  return (
    <div class="flex flex-col gap-3">
      <h3 class="text-sm font-semibold text-fg">{importer.label}</h3>
      <ImportPreviewTable rows={rows} previewColumns={importer.previewColumns} pageSize={10} />
    </div>
  );
}
