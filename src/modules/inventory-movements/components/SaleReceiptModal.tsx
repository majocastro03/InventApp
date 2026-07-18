import { Printer } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Barcode } from "@/shared/components/Barcode";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { getCompany } from "@/modules/settings/services/companyService";
import type { ProductView } from "@/modules/products/types";
import type { SaleInfo } from "../types";

interface SaleReceiptModalProps {
  open: boolean;
  onClose: () => void;
  product: ProductView | null;
  note: string;
  /** Fecha/hora ISO del movimiento. */
  date: string;
  /** Detalle de venta calculado al registrar la salida. */
  sale: SaleInfo | null;
}

/** Separa una fecha ISO en fecha y hora locales (es-CO). */
function splitDateTime(iso: string): { fecha: string; hora: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { fecha: "—", hora: "" };
  return {
    fecha: d.toLocaleDateString("es-CO", { year: "numeric", month: "2-digit", day: "2-digit" }),
    hora: d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

export function SaleReceiptModal({ open, onClose, product, note, date, sale }: SaleReceiptModalProps) {
  // Se recarga cada vez que se abre, para reflejar cambios recientes en Configuración.
  const { data: company } = useAsync(getCompany, [open]);

  if (!product || !sale) return null;

  const unit = unitShort[toUnit(product.unit)];
  const code = product.internalCode || product.manualCode || `INV-${String(product.id).padStart(5, "0")}`;
  const { fecha, hora } = splitDateTime(date);

  const grossTotal = Math.round(sale.unitPrice * sale.quantity);
  const discountTotal = Math.max(0, grossTotal - sale.saleTotal);
  const hasDiscount = discountTotal > 0;
  const discountLabel =
    sale.discountType === "percent" ? `${formatNumber(sale.discountValue)}%` : formatCurrency(sale.discountValue);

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
      subtitle="Salida de inventario registrada"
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
          <div class="mt-1 flex justify-center">
            <Barcode value={code} height={40} narrow={1.4} />
          </div>
          <div class="font-mono text-[11px] text-neutral-600">{code}</div>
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
            <tr class="align-top">
              <td class="py-1 tabular-nums">{formatNumber(sale.quantity)}</td>
              <td class="py-1 pr-2">
                <div class="font-medium leading-tight">{product.name}</div>
                <div class="text-[11px] text-neutral-600">
                  {formatNumber(sale.quantity)} {unit} × {formatCurrency(sale.unitPrice)}
                </div>
              </td>
              <td class="py-1 text-right tabular-nums">{formatCurrency(grossTotal)}</td>
            </tr>
          </tbody>
        </table>

        <Sep />

        {/* Totales */}
        <div class="flex flex-col gap-1 text-xs">
          <div class="flex justify-between">
            <span>Subtotal:</span>
            <span class="tabular-nums">{formatCurrency(grossTotal)}</span>
          </div>
          {hasDiscount ? (
            <div class="flex justify-between">
              <span>Descuento ({discountLabel}):</span>
              <span class="tabular-nums">− {formatCurrency(discountTotal)}</span>
            </div>
          ) : null}
          <div class="mt-1 flex items-center justify-between border-t border-neutral-400 pt-1">
            <span class="text-base font-bold">Total:</span>
            <span class="text-base font-bold tabular-nums">{formatCurrency(sale.saleTotal)}</span>
          </div>
          <div class="flex justify-between text-neutral-600">
            <span>Cantidad ítems:</span>
            <span class="tabular-nums">1</span>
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
