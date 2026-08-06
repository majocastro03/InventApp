import { useRef, useState } from "preact/hooks";
import { Download, FileSpreadsheet, UploadCloud } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { useToast } from "@/shared/components/ui/Toast";
import { describeError } from "@/shared/utils/errors";
import { logInfo } from "@/shared/utils/log";
import { parseSpreadsheet, downloadTemplate } from "../services/excel";
import type { AnalyzedRow, EntityImporter } from "../types";
import { ImportPreviewTable } from "./ImportPreviewTable";

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  importer: EntityImporter;
  onImported: () => void;
}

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
      logInfo(`[importación] ${msg} (archivo: ${fileName})`);
      toast.success(msg);
      onImported();
      reset();
      onClose();
    } catch (err) {
      console.error(`Importación de ${importer.label} fallida:`, err);
      toast.error(`Ocurrió un error durante la importación: ${describeError(err)}`);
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
      // El motivo real (permisos, carpeta inexistente, archivo abierto en Excel) va
      // al toast y al log: en un equipo instalado no hay consola para consultarlo.
      console.error("Descarga de plantilla fallida:", err);
      toast.error(`No se pudo descargar la plantilla: ${describeError(err)}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Importar ${importer.label}`}
      subtitle="Carga masiva desde Excel o CSV"
      size="xl"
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
            {newCount === 0 ? (
              <p class="text-sm text-amber-400">
                No hay filas nuevas para importar. Revisa los duplicados y errores en la tabla.
              </p>
            ) : null}

            <ImportPreviewTable rows={rows} previewColumns={importer.previewColumns} />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
