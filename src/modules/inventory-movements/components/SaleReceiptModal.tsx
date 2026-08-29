import { Printer } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Barcode } from "@/shared/components/Barcode";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatNumber, parseAppDate } from "@/shared/utils/format";
import { getCompany } from "@/modules/settings/services/companyService";
import type { ReceiptItem } from "../types";

interface SaleReceiptModalProps {
  open: boolean;
  onClose: () => void;
  /** Productos vendidos, uno por línea del recibo. */
  items: ReceiptItem[];
  note: string;
  /** Fecha/hora de la venta: ISO del momento, o el `created_at` guardado. */
  date: string;
  /** Código del producto para el código de barras; solo en ventas de un solo ítem. */
  code?: string | null;
  /** Número de la venta (VTA-00001). */
  saleCode?: string;
  /** Se está reimprimiendo una venta anterior, no una recién registrada. */
  reprint?: boolean;
}

/** Separa una fecha en fecha y hora locales (es-CO). */
function splitDateTime(value: string): { fecha: string; hora: string } {
  const d = parseAppDate(value);
  if (!d) return { fecha: "—", hora: "" };
  return {
    fecha: d.toLocaleDateString("es-CO", { year: "numeric", month: "2-digit", day: "2-digit" }),
    hora: d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

export function SaleReceiptModal({
  open,
  onClose,
  items,
  note,
  date,
  code,
  saleCode,
  reprint,
}: SaleReceiptModalProps) {
  // Se recarga cada vez que se abre, para reflejar cambios recientes en Configuración.
  const { data: company } = useAsync(getCompany, [open]);

  if (items.length === 0) return null;

  const { fecha, hora } = splitDateTime(date);

  const lines = items.map((it) => {
    const grossTotal = Math.round(it.sale.unitPrice * it.sale.quantity);
    const discountTotal = Math.max(0, grossTotal - it.sale.saleTotal);
    const discountLabel =
      it.sale.discountType === "percent"
        ? `${formatNumber(it.sale.discountValue)}%`
        : formatCurrency(it.sale.discountValue);
    return { ...it, grossTotal, discountTotal, discountLabel };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.grossTotal, 0);
  const total = lines.reduce((sum, l) => sum + l.sale.saleTotal, 0);
  const discountTotal = Math.max(0, subtotal - total);

  const bizName = company?.name?.trim() || "Mi Empresa";
  const nitLine = company?.nit
    ? `NIT: ${company.nit}${company.verificationDigit ? `-${company.verificationDigit}` : ""}`
    : "";
  const phones = [company?.phone, company?.mobile].filter(Boolean).join(" · ");

  const Sep = () => <div class="my-2 border-t border-dashed border-neutral-400" />;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Recibo de venta"
      subtitle={
        (reprint ? saleCode ?? "Venta" : "Venta registrada") +
        (lines.length === 1 ? "" : ` · ${lines.length} productos`)
      }
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={() => window.print()}>
            <Printer size={16} />
            Imprimir
          </Button>
        </>
      }
    >
      <div class="print-area mx-auto max-w-[320px] rounded-lg bg-white px-5 py-5 text-black">
        {/* Encabezado del negocio */}
        <div class="flex flex-col items-center text-center leading-tight">
          {company?.logo ? <img src={company.logo} alt={bizName} class="mb-1 max-h-16 object-contain" /> : null}
          <div class="text-base font-bold uppercase">{bizName}</div>
          {company?.legalName ? <div class="text-xs">{company.legalName}</div> : null}
          {nitLine ? <div class="text-xs">{nitLine}</div> : null}
          {company?.regime ? <div class="text-xs">{company.regime}</div> : null}
          {company?.address ? <div class="text-xs">{company.address}</div> : null}
          {company?.city ? <div class="text-xs">{company.city}</div> : null}
          {phones ? <div class="text-xs">Tel: {phones}</div> : null}
          {company?.email ? <div class="text-xs">{company.email}</div> : null}
          {company?.website ? <div class="text-xs">{company.website}</div> : null}
        </div>

        <Sep />

        <div class="text-center">
          <div class="text-sm font-bold tracking-wide">RECIBO DE VENTA</div>
          {saleCode ? <div class="font-mono text-[11px] text-neutral-600">N° {saleCode}</div> : null}
          {/* El código de barras solo tiene sentido cuando la venta es de un solo producto. */}
          {code ? (
            <>
              <div class="mt-1 flex justify-center">
                <Barcode value={code} height={40} narrow={1.4} />
              </div>
              <div class="font-mono text-[11px] text-neutral-600">{code}</div>
            </>
          ) : null}
        </div>

        <Sep />

        {/* Fecha y hora */}
        <div class="flex justify-between text-xs">
          <span>
            <span class="font-semibold">Fecha:</span> {fecha}
          </span>
          <span>
            <span class="font-semibold">Hora:</span> {hora}
          </span>
        </div>

        <Sep />

        {/* Detalle */}
        <table class="w-full text-xs">
          <thead>
            <tr class="border-b border-neutral-400 text-left">
              <th class="pb-1 font-semibold">Cant</th>
              <th class="pb-1 font-semibold">Detalle</th>
              <th class="pb-1 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} class="align-top">
                <td class="py-1 tabular-nums">{formatNumber(l.sale.quantity)}</td>
                <td class="py-1 pr-2">
                  <div class="font-medium leading-tight">{l.name}</div>
                  {l.description ? (
                    <div class="text-[11px] leading-tight text-neutral-700">{l.description}</div>
                  ) : null}
                  <div class="text-[11px] text-neutral-600">
                    {formatNumber(l.sale.quantity)} {l.unit} × {formatCurrency(l.sale.unitPrice)}
                  </div>
                  {l.discountTotal > 0 ? (
                    <div class="text-[11px] text-neutral-600">
                      Desc. {l.discountLabel} → {formatCurrency(l.sale.finalUnitPrice)} c/u
                    </div>
                  ) : null}
                </td>
                <td class="py-1 text-right tabular-nums">{formatCurrency(l.grossTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Sep />

        {/* Totales */}
        <div class="flex flex-col gap-1 text-xs">
          <div class="flex justify-between">
            <span>Subtotal:</span>
            <span class="tabular-nums">{formatCurrency(subtotal)}</span>
          </div>
          {discountTotal > 0 ? (
            <div class="flex justify-between">
              <span>Descuentos:</span>
              <span class="tabular-nums">− {formatCurrency(discountTotal)}</span>
            </div>
          ) : null}
          <div class="mt-1 flex items-center justify-between border-t border-neutral-400 pt-1">
            <span class="text-base font-bold">Total:</span>
            <span class="text-base font-bold tabular-nums">{formatCurrency(total)}</span>
          </div>
          <div class="flex justify-between text-neutral-600">
            <span>Cantidad ítems:</span>
            <span class="tabular-nums">{lines.length}</span>
          </div>
        </div>

        {note ? (
          <>
            <Sep />
            <div class="text-xs">
              <span class="font-semibold">Nota:</span> {note}
            </div>
          </>
        ) : null}

        <Sep />

        <div class="text-center text-xs leading-tight text-neutral-600">
          {company?.legalNote ? <div class="mb-1">{company.legalNote}</div> : null}
          <div class="font-semibold text-black">¡Gracias por su compra!</div>
          <div class="mt-0.5">{bizName}</div>
        </div>
      </div>
    </Modal>
  );
}
