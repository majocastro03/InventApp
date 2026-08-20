import type { ComponentChildren } from "preact";
import { MapPin, Pencil, Printer } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/shared/utils/format";
import { unitLabel, unitShort, toUnit } from "@/shared/utils/units";
import { stockStatusLabel, stockStatusTone } from "@/shared/utils/stock";
import { profitPercentFor } from "@/shared/utils/pricing";
import type { ProductView } from "../types";

interface ProductDetailModalProps {
  open: boolean;
  onClose: () => void;
  product: ProductView | null;
  onEdit: (product: ProductView) => void;
  onPrint: (product: ProductView) => void;
}

export function ProductDetailModal({ open, onClose, product, onEdit, onPrint }: ProductDetailModalProps) {
  if (!product) return null;

  const p = product;
  const u = toUnit(p.unit);
  const utility = p.finalPrice - p.cost;
  // El porcentaje se muestra con la misma lectura con que se calculó el precio.
  const profitMode = p.profitMode ?? "margin";
  const profitPercent = profitPercentFor(p.cost, p.finalPrice, profitMode);
  const inventoryValue = p.finalPrice * p.quantity;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={p.name}
      subtitle={p.internalCode ?? "Sin código interno"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button variant="secondary" onClick={() => onPrint(p)}>
            <Printer size={16} />
            Etiqueta
          </Button>
          <Button onClick={() => onEdit(p)}>
            <Pencil size={16} />
            Editar
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-5">
        {/* Resumen: foto, estado y ubicación */}
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
          {p.image ? (
            <img
              src={p.image}
              alt={p.name}
              class="h-32 w-32 shrink-0 rounded-xl border border-border-soft object-cover"
            />
          ) : null}
          <div class="flex flex-1 flex-col gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <Badge tone={stockStatusTone[p.status]}>{stockStatusLabel[p.status]}</Badge>
              <Badge tone={p.inventory === "electronica" ? "purple" : "info"}>
                {p.inventory === "electronica" ? "Electrónica" : "General"}
              </Badge>
              {p.discountAmount > 0 ? <Badge tone="success">Con descuento</Badge> : null}
            </div>

            <div class="flex items-center gap-2 rounded-lg border border-border bg-panel-2 px-3 py-2.5">
              <MapPin size={16} class="shrink-0 text-muted" />
              <span class="text-xs text-muted">Ubicación por estante</span>
              <span class="ml-auto text-sm font-semibold text-fg">{p.shelfLocation || "Sin asignar"}</span>
            </div>

            {p.description ? (
              <p class="whitespace-pre-line text-sm text-muted">{p.description}</p>
            ) : (
              <p class="text-sm text-faint">Sin descripción</p>
            )}
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Section title="Clasificación">
            <Row label="Categoría" value={p.categoryName ?? "—"} />
            <Row label="Marca" value={p.brandName ?? "—"} />
            <Row label="Proveedor" value={p.supplierName ?? "—"} />
          </Section>

          <Section title="Identificación">
            <Row label="Código interno" value={p.internalCode ?? "—"} mono />
            <Row label="Código manual" value={p.manualCode ?? "—"} mono />
            <Row label="Código de barras" value={p.barcode ?? "—"} mono />
          </Section>

          <Section title="Existencias">
            <Row label="Cantidad disponible" value={`${formatNumber(p.quantity)} ${unitShort[u]}`} />
            <Row label="Stock mínimo" value={`${formatNumber(p.minStock)} ${unitShort[u]}`} />
            <Row label="Unidad de medida" value={unitLabel[u]} />
            <Row label="Estado" value={stockStatusLabel[p.status]} />
          </Section>

          <Section title="Fechas">
            <Row label="Fecha de ingreso" value={formatDate(p.entryDate)} />
            <Row label="Registrado" value={formatDateTime(p.createdAt)} />
          </Section>

          <Section title="Precios" class="sm:col-span-2">
            <Row label="Costo" value={formatCurrency(p.cost)} />
            <Row label="Precio de venta" value={formatCurrency(p.price)} />
            {p.discountAmount > 0 ? (
              <Row
                label={p.discountType === "percent" ? `Descuento (${formatNumber(p.discountPercent)} %)` : "Descuento"}
                value={`− ${formatCurrency(p.discountAmount)}`}
              />
            ) : null}
            <Row label="Precio final" value={formatCurrency(p.finalPrice)} strong />
            <Row
              label="Utilidad por unidad"
              value={
                profitPercent != null
                  ? `${formatCurrency(utility)} (${formatNumber(Math.round(profitPercent))} % ${
                      profitMode === "margin" ? "de margen" : "sobre el costo"
                    })`
                  : formatCurrency(utility)
              }
              tone={utility < 0 ? "danger" : undefined}
            />
            <Row label="Valor en inventario" value={formatCurrency(inventoryValue)} />
          </Section>
        </div>
      </div>
    </Modal>
  );
}

function Section({ title, class: className, children }: { title: string; class?: string; children: ComponentChildren }) {
  return (
    <div class={"rounded-lg border border-border bg-panel-2 p-4 " + (className ?? "")}>
      <h3 class="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">{title}</h3>
      <dl class="flex flex-col gap-1.5">{children}</dl>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
  strong,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
  tone?: "danger";
}) {
  const valueClass = [
    "text-right text-sm tabular-nums",
    mono ? "font-mono text-xs" : "",
    strong ? "font-semibold" : "",
    tone === "danger" ? "text-red-400" : "text-fg",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-sm text-muted">{label}</dt>
      <dd class={valueClass}>{value}</dd>
    </div>
  );
}
