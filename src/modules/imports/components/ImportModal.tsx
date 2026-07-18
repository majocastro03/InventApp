import { useRef, useState } from "preact/hooks";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Badge, type BadgeTone } from "@/shared/components/ui/Badge";
import { useToast } from "@/shared/components/ui/Toast";
import { parseSpreadsheet, downloadTemplate } from "../services/excel";
import type { AnalyzedRow, EntityImporter, RowStatus } from "../types";

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  importer: EntityImporter;
  onImported: () => void;
}

const STATUS_META: Record<RowStatus, { tone: BadgeTone; label: string }> = {
  new: { tone: "success", label: "Nuevo" },
  duplicate: { tone: "warning", label: "Duplicado" },
  error: { tone: "danger", label: "Error" },
};

const MAX_PREVIEW = 100;

export function ImportModal({ open, onClose, importer, onImported }: ImportModalProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [rows, setRows] = useState<AnalyzedRow[] | null>(null);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setFileName("");
    setRows(null);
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
    setRows(null);
    setAnalyzing(true);
    try {
      const raw = await parseSpreadsheet(file);
      if (raw.length === 0) {
        toast.error("El archivo no tiene filas de datos");
        setAnalyzing(false);
        return;
      }
      setRows(await importer.analyze(raw));
    } catch (err) {
      console.error(err);
      toast.error("No se pudo leer el archivo. Verifica que sea un Excel (.xlsx) o CSV válido.");
    } finally {
      setAnalyzing(false);
    }
  };

  const newCount = rows?.filter((r) => r.status === "new").length ?? 0;
  const dupCount = rows?.filter((r) => r.status === "duplicate").length ?? 0;
  const errCount = rows?.filter((r) => r.status === "error").length ?? 0;

  const doImport = async () => {
    if (!rows) return;
    setImporting(true);
    try {
      const res = await importer.commit(rows);
      const created: string[] = [];
      if (res.createdCategories) created.push(`${res.createdCategories} categoría(s)`);
      if (res.createdBrands) created.push(`${res.createdBrands} marca(s)`);
      if (res.createdSuppliers) created.push(`${res.createdSuppliers} proveedor(es)`);
      let msg = `${res.inserted} ${importer.label.toLowerCase()} importado(s)`;
      if (res.duplicates || res.errors) msg += ` · ${res.duplicates + res.errors} omitido(s)`;
      if (created.length) msg += ` · creados: ${created.join(", ")}`;
      toast.success(msg);
      onImported();
      reset();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Ocurrió un error durante la importación");
      setImporting(false);
    }
  };

  const onDownloadTemplate = async () => {
    try {
      const savedPath = await downloadTemplate(
        importer.fileBase,
        importer.templateHeaders,
        importer.templateExample,
      );
      // En escritorio devuelve la ruta donde se guardó; en navegador descarga directo.
      if (savedPath) toast.success(`Plantilla guardada en: ${savedPath}`);
    } catch (err) {
      console.error(err);
      toast.error("No se pudo descargar la plantilla");
    }
  };

  const shown = rows?.slice(0, MAX_PREVIEW) ?? [];

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Importar ${importer.label}`}
      subtitle="Carga masiva desde Excel o CSV"
      size="lg"
      footer={
        rows ? (
          <>
            <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={importing}>
              Elegir otro archivo
            </Button>
            <Button onClick={doImport} disabled={importing || newCount === 0}>
              {importing ? "Importando..." : `Importar ${newCount} nuevo(s)`}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={close}>
            Cerrar
          </Button>
        )
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        class="hidden"
        onChange={onPick}
      />

      <div class="flex flex-col gap-5">
        <p class="text-sm text-muted">{importer.description}</p>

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
        ) : rows ? (
          <div class="flex flex-col gap-3">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="success">{newCount} nuevo(s)</Badge>
              <Badge tone="warning">{dupCount} duplicado(s)</Badge>
              <Badge tone="danger">{errCount} con error</Badge>
              <span class="text-faint">de {rows.length} fila(s)</span>
            </div>

            {newCount === 0 ? (
              <p class="text-sm text-amber-400">
                No hay filas nuevas para importar. Revisa los duplicados y errores en la tabla.
              </p>
            ) : null}

            <div class="overflow-x-auto rounded-lg border border-border-soft">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                    <th class="px-3 py-2 font-medium">#</th>
                    {importer.previewColumns.map((c) => (
                      <th key={c} class="px-3 py-2 font-medium">
                        {c}
                      </th>
                    ))}
                    <th class="px-3 py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const meta = STATUS_META[r.status];
                    return (
                      <tr key={r.rowNumber} class="border-b border-border-soft last:border-0">
                        <td class="px-3 py-2 text-faint tabular-nums">{r.rowNumber}</td>
                        {r.display.map((d, idx) => (
                          <td key={idx} class="px-3 py-2 text-fg">
                            {d}
                          </td>
                        ))}
                        <td class="px-3 py-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {r.message ? <div class="mt-0.5 text-xs text-faint">{r.message}</div> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length > MAX_PREVIEW ? (
              <p class="text-xs text-faint">
                Mostrando las primeras {MAX_PREVIEW} filas de {rows.length}. Se importarán todas las filas nuevas.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
