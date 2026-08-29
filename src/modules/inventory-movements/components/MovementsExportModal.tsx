import { useEffect, useMemo, useState } from "preact/hooks";
import { Download } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { useToast } from "@/shared/components/ui/Toast";
import { formatDateTime, localDay } from "@/shared/utils/format";
import { exportToExcel } from "@/modules/imports/services/excel";
import { saleCode, type MovementType } from "@/shared/db/schema";
import type { MovementView } from "../types";

interface MovementsExportModalProps {
  open: boolean;
  onClose: () => void;
  movements: MovementView[];
}

const TYPE_LABEL: Record<MovementType, string> = {
  in: "Entrada",
  out: "Venta",
  adjustment: "Ajuste",
};

// Sufijo del nombre de archivo por tipo (plural), para reportes filtrados.
const TYPE_FILE: Record<MovementType, string> = {
  in: "entradas",
  out: "ventas",
  adjustment: "ajustes",
};

export function MovementsExportModal({ open, onClose, movements }: MovementsExportModalProps) {
  const toast = useToast();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | MovementType>("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setDateFrom("");
      setDateTo("");
      setTypeFilter("");
    }
  }, [open]);

  const rangeInvalid = !!dateFrom && !!dateTo && dateFrom > dateTo;

  const selected = useMemo(() => {
    if (rangeInvalid) return [];
    return movements.filter((m) => {
      if (typeFilter && m.type !== typeFilter) return false;
      const day = localDay(m.createdAt);
      if (dateFrom && (!day || day < dateFrom)) return false;
      if (dateTo && (!day || day > dateTo)) return false;
      return true;
    });
  }, [movements, dateFrom, dateTo, typeFilter, rangeInvalid]);

  const buildFilename = (): string => {
    const range =
      dateFrom && dateTo
        ? `${dateFrom}_a_${dateTo}`
        : dateFrom
          ? `desde_${dateFrom}`
          : dateTo
            ? `hasta_${dateTo}`
            : "todos";
    const typePart = typeFilter ? `_${TYPE_FILE[typeFilter]}` : "";
    return `movimientos${typePart}_${range}`;
  };

  const submit = async () => {
    if (rangeInvalid) return toast.error("La fecha 'Desde' no puede ser posterior a 'Hasta'");
    if (selected.length === 0) return toast.error("No hay movimientos en el rango seleccionado");

    setExporting(true);
    try {
      const headers = [
        "Fecha",
        "N° venta",
        "Producto",
        "Descripción",
        "Tipo",
        "Cantidad",
        "Stock resultante",
        "Precio unitario",
        "Descuento",
        "Precio final",
        "Total venta",
        "Nota",
      ];
      const discountText = (m: MovementView): string => {
        if (m.type !== "out" || !m.discountType || m.discountValue <= 0) return "";
        return m.discountType === "percent" ? `${m.discountValue}%` : `$ ${m.discountValue}`;
      };
      const rows: (string | number)[][] = selected.map((m) => [
        formatDateTime(m.createdAt),
        m.saleId != null ? saleCode(m.saleId) : "",
        m.productName,
        m.productDescription ?? "",
        TYPE_LABEL[m.type],
        m.quantity,
        m.resultingQty,
        m.type === "out" ? m.unitPrice : "",
        discountText(m),
        m.type === "out" ? m.finalUnitPrice : "",
        m.type === "out" ? m.saleTotal : "",
        m.note ?? "",
      ]);

      const saved = await exportToExcel(buildFilename(), "Movimientos", headers, rows);
      toast.success(typeof saved === "string" ? `Reporte guardado en: ${saved}` : "Reporte descargado");
      onClose();
    } catch (err) {
      toast.error("No se pudo generar el reporte");
      console.error(err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Exportar movimientos a Excel"
      subtitle="Elige el rango de fechas y el tipo de movimiento"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={exporting}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={exporting || rangeInvalid || selected.length === 0}>
            <Download size={16} />
            {exporting ? "Generando..." : "Descargar"}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-4">
        <div class="grid grid-cols-2 gap-3">
          <Field label="Desde" hint="Vacío = sin límite inicial">
            <Input type="date" value={dateFrom} onInput={(e) => setDateFrom((e.target as HTMLInputElement).value)} />
          </Field>
          <Field label="Hasta" hint="Vacío = sin límite final">
            <Input type="date" value={dateTo} onInput={(e) => setDateTo((e.target as HTMLInputElement).value)} />
          </Field>
        </div>

        <Field label="Tipo de movimiento">
          <Select value={typeFilter} onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value as "" | MovementType)}>
            <option value="">Todos</option>
            <option value="in">Entradas</option>
            <option value="out">Ventas</option>
            <option value="adjustment">Ajustes</option>
          </Select>
        </Field>

        {rangeInvalid ? (
          <p class="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            La fecha "Desde" no puede ser posterior a "Hasta".
          </p>
        ) : (
          <p class="rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs text-muted">
            Se exportarán <span class="font-medium text-fg">{selected.length}</span> movimiento(s).
          </p>
        )}
      </div>
    </Modal>
  );
}
