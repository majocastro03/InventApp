import { useEffect, useMemo, useState } from "preact/hooks";
import { Minus, Plus, ShoppingCart, Trash2, X } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { discountAmountFor, type DiscountType } from "@/shared/utils/discount";
import { saleCode } from "@/shared/db/schema";
import { productDiscount, type ProductView } from "@/modules/products/types";
import { createSale, saleInfoFor } from "../services/movementService";
import type { MovementDiscountMode, ReceiptItem } from "../types";
import { ProductCatalog, codeOf } from "./ProductCatalog";
import { SaleReceiptModal } from "./SaleReceiptModal";

interface CartLine {
  product: ProductView;
  /** Cantidad como texto, para no pelear con el input mientras se escribe. */
  qty: string;
  discountMode: MovementDiscountMode;
  manualType: DiscountType;
  manualValue: string;
}

interface ReceiptData {
  items: ReceiptItem[];
  note: string;
  date: string;
  /** Código del producto cuando la venta es de un solo ítem. */
  code: string | null;
  /** Número de la venta (VTA-00001). */
  saleCode: string;
}

interface SaleModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductView[];
  onSaved: () => void;
}

const discountModeOptions: { value: MovementDiscountMode; label: string }[] = [
  { value: "none", label: "Sin desc." },
  { value: "product", label: "Del producto" },
  { value: "manual", label: "Manual" },
];

/** True si el producto tiene un descuento configurado (activo o no) que descuenta algo. */
const hasConfiguredDiscount = (p: ProductView): boolean =>
  discountAmountFor(p.price, { ...productDiscount(p), active: true }) > 0;

export function SaleModal({ open, onClose, products, onSaved }: SaleModalProps) {
  const toast = useToast();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (open) {
      setLines([]);
      setNote("");
    }
  }, [open]);

  const addProduct = (p: ProductView) => {
    if (p.quantity <= 0) return;
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === p.id);
      // Si ya está en la venta, se suma una unidad en lugar de repetir la línea.
      if (idx >= 0) {
        const next = [...prev];
        const current = Number(next[idx].qty) || 0;
        next[idx] = { ...next[idx], qty: String(Math.min(p.quantity, current + 1)) };
        return next;
      }
      return [
        ...prev,
        {
          product: p,
          qty: "1",
          // Si el producto tiene descuento activo, la venta lo trae precargado.
          discountMode: discountAmountFor(p.price, productDiscount(p)) > 0 ? "product" : "none",
          manualType: "percent",
          manualValue: "",
        },
      ];
    });
  };

  const updateLine = (id: number, patch: Partial<CartLine>) =>
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));

  /** Suma o resta al contador de la línea, sin pasarse del stock disponible. */
  const stepQty = (id: number, delta: number) =>
    setLines((prev) =>
      prev.map((l) => {
        if (l.product.id !== id) return l;
        const next = Math.min(l.product.quantity, Math.max(0, (Number(l.qty) || 0) + delta));
        return { ...l, qty: String(next) };
      }),
    );

  const removeLine = (id: number) => setLines((prev) => prev.filter((l) => l.product.id !== id));

  // Cálculo por línea con la misma función que usa el servicio al guardar.
  const computed = useMemo(
    () =>
      lines.map((l) => {
        const qty = Number(l.qty) || 0;
        const sale = saleInfoFor(l.product, {
          productId: l.product.id,
          quantity: qty,
          discountMode: l.discountMode,
          manualDiscountType: l.manualType,
          manualDiscountValue: Number(l.manualValue) || 0,
        });
        const discountAmount = sale.unitPrice - sale.finalUnitPrice;
        return {
          line: l,
          sale,
          discountAmount,
          grossTotal: Math.round(sale.unitPrice * qty),
          invalidQty: qty <= 0,
          insufficient: qty > l.product.quantity,
          belowCost: discountAmount > 0 && sale.finalUnitPrice < l.product.cost,
        };
      }),
    [lines],
  );

  const subtotal = computed.reduce((sum, c) => sum + c.grossTotal, 0);
  const total = computed.reduce((sum, c) => sum + c.sale.saleTotal, 0);
  const discountTotal = Math.max(0, subtotal - total);
  const totalUnits = computed.reduce((sum, c) => sum + (Number(c.line.qty) || 0), 0);
  const hasErrors = computed.some((c) => c.invalidQty || c.insufficient || c.belowCost);

  const save = async () => {
    if (lines.length === 0) return toast.error("Agrega al menos un producto a la venta");
    const bad = computed.find((c) => c.invalidQty || c.insufficient || c.belowCost);
    if (bad) {
      if (bad.invalidQty) return toast.error(`Ingresa una cantidad válida para "${bad.line.product.name}"`);
      if (bad.insufficient) {
        const u = unitShort[toUnit(bad.line.product.unit)];
        return toast.error(
          `Stock insuficiente de "${bad.line.product.name}": solo hay ${formatNumber(bad.line.product.quantity)} ${u}`,
        );
      }
      return toast.error(`El descuento de "${bad.line.product.name}" deja el precio por debajo del costo`);
    }

    setSaving(true);
    try {
      const result = await createSale({
        lines: lines.map((l) => ({
          productId: l.product.id,
          quantity: Number(l.qty) || 0,
          discountMode: l.discountMode,
          manualDiscountType: l.manualType,
          manualDiscountValue: Number(l.manualValue) || 0,
        })),
        note,
      });

      const items: ReceiptItem[] = result.lines.flatMap((r) => {
        const p = products.find((x) => x.id === r.productId);
        return p
          ? [
              {
                name: p.name,
                description: p.description?.trim() || null,
                unit: unitShort[toUnit(p.unit)],
                sale: r.sale,
              },
            ]
          : [];
      });

      toast.success(result.lines.length === 1 ? "Venta registrada" : `Venta registrada (${result.lines.length} productos)`);
      onSaved();
      setReceipt({
        items,
        note: note.trim(),
        date: new Date().toISOString(),
        code: lines.length === 1 ? codeOf(lines[0].product) : null,
        saleCode: saleCode(result.saleId),
      });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar la venta");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Registrar venta"
        subtitle="Busca los productos en el catálogo y ajusta el resumen de la venta"
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving || lines.length === 0 || hasErrors}>
              <ShoppingCart size={16} />
              {saving ? "Guardando..." : `Registrar venta · ${formatCurrency(total)}`}
            </Button>
          </>
        }
      >
        <div class="grid grid-cols-1 gap-5 lg:h-[64vh] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* ───────── Catálogo: filtros + tabla ───────── */}
          <ProductCatalog
            products={products}
            selectedIds={lines.map((l) => l.product.id)}
            onPick={addProduct}
            requireStock
            defaultOnlyInStock
            resetKey={open}
            addLabel="Agregar a la venta"
          />

          {/* ───────── Resumen de la venta ───────── */}
          <section class="flex min-h-0 flex-col gap-3 lg:border-l lg:border-border lg:pl-5">
            <div class="flex shrink-0 items-center justify-between gap-2">
              <span class="text-xs font-medium text-muted">
                Resumen de la venta{lines.length > 0 ? ` (${lines.length})` : ""}
              </span>
              {lines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setLines([])}
                  class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-subtle hover:text-red-400"
                >
                  <X size={13} />
                  Vaciar
                </button>
              ) : null}
            </div>

            <div class="min-h-0 flex-1 lg:overflow-y-auto">
              {computed.length === 0 ? (
                <div class="flex h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                  <ShoppingCart size={22} class="text-faint" />
                  <p class="text-sm text-muted">Aún no has agregado productos</p>
                  <p class="text-xs text-faint">Búscalos en el catálogo y haz clic para agregarlos.</p>
                </div>
              ) : (
                <div class="flex flex-col gap-2.5">
                  {computed.map(({ line, sale, discountAmount, invalidQty, insufficient, belowCost }) => {
                    const p = line.product;
                    const u = unitShort[toUnit(p.unit)];
                    const canUseProductDiscount = hasConfiguredDiscount(p);
                    return (
                      <div key={p.id} class="flex flex-col gap-2.5 rounded-lg border border-border bg-panel-2 p-3">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <div class="truncate text-[13px]" title={`${codeOf(p)} · ${p.name}`}>
                              <span class="font-semibold tabular-nums text-fg">{codeOf(p)}</span>
                              <span class="text-faint"> · </span>
                              <span class="text-muted">{p.name}</span>
                            </div>
                            {p.description ? (
                              <div class="truncate text-[11px] text-muted" title={p.description}>
                                {p.description}
                              </div>
                            ) : null}
                            <div class="truncate text-[11px] text-faint">
                              Stock: {formatNumber(p.quantity)} {u}
                            </div>
                          </div>
                          <button
                            type="button"
                            title="Quitar de la venta"
                            aria-label="Quitar de la venta"
                            onClick={() => removeLine(p.id)}
                            class="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-red-400"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {/* Cantidad + total de la línea */}
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <div class="flex items-center rounded-lg border border-border bg-panel">
                              <button
                                type="button"
                                aria-label="Quitar una unidad"
                                onClick={() => stepQty(p.id, -1)}
                                class="flex h-8 w-8 items-center justify-center rounded-l-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                              >
                                <Minus size={14} />
                              </button>
                              {/* input propio: el de Field trae alto y padding fijos que no encajan en el stepper */}
                              <input
                                type="number"
                                min="0"
                                step="any"
                                aria-label={`Cantidad (${u})`}
                                value={line.qty}
                                onInput={(e) => updateLine(p.id, { qty: (e.target as HTMLInputElement).value })}
                                class={cn(
                                  "h-8 w-16 border-x border-border bg-transparent px-1 text-center text-sm tabular-nums",
                                  "text-fg focus:outline-none",
                                  // sin flechitas nativas: el stepper ya tiene sus botones
                                  "[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                                  insufficient || invalidQty ? "text-red-400" : "",
                                )}
                              />
                              <button
                                type="button"
                                aria-label="Agregar una unidad"
                                onClick={() => stepQty(p.id, 1)}
                                class="flex h-8 w-8 items-center justify-center rounded-r-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                            <span class="text-[11px] text-faint">{u}</span>
                          </div>

                          <div class="text-right">
                            <div class="text-sm font-semibold tabular-nums text-fg">
                              {formatCurrency(sale.saleTotal)}
                            </div>
                            <div class="text-[11px] tabular-nums text-faint">
                              {discountAmount > 0 ? (
                                <>
                                  <span class="line-through">{formatCurrency(sale.unitPrice)}</span>{" "}
                                  <span class={belowCost ? "text-red-400" : "text-accent"}>
                                    {formatCurrency(sale.finalUnitPrice)}
                                  </span>{" "}
                                  c/u
                                </>
                              ) : (
                                <>{formatCurrency(sale.unitPrice)} c/u</>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Descuento */}
                        <div class="grid grid-cols-3 gap-1.5">
                          {discountModeOptions.map((opt) => {
                            const disabled = opt.value === "product" && !canUseProductDiscount;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={disabled}
                                title={disabled ? "El producto no tiene descuento configurado" : undefined}
                                onClick={() => updateLine(p.id, { discountMode: opt.value })}
                                class={cn(
                                  "rounded-lg border px-1 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                  line.discountMode === opt.value
                                    ? "border-accent bg-accent/15 text-accent"
                                    : "border-border bg-panel text-muted hover:text-fg",
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {line.discountMode === "manual" ? (
                          <div class="grid grid-cols-2 gap-2">
                            <Field label="Tipo">
                              <Select
                                value={line.manualType}
                                onChange={(e) =>
                                  updateLine(p.id, {
                                    manualType: (e.target as HTMLSelectElement).value as DiscountType,
                                  })
                                }
                              >
                                <option value="percent">Porcentaje (%)</option>
                                <option value="amount">Monto fijo (COP)</option>
                              </Select>
                            </Field>
                            {line.manualType === "percent" ? (
                              <Field label="Descuento (%)">
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  value={line.manualValue}
                                  onInput={(e) =>
                                    updateLine(p.id, { manualValue: (e.target as HTMLInputElement).value })
                                  }
                                  placeholder="0"
                                />
                              </Field>
                            ) : (
                              <Field label="Descuento (COP)">
                                <CurrencyInput
                                  value={line.manualValue}
                                  onValueChange={(v) => updateLine(p.id, { manualValue: v })}
                                />
                              </Field>
                            )}
                          </div>
                        ) : null}

                        {insufficient ? (
                          <p class="text-[11px] text-red-400">
                            Solo hay {formatNumber(p.quantity)} {u} en stock.
                          </p>
                        ) : invalidQty ? (
                          <p class="text-[11px] text-red-400">La cantidad debe ser mayor a 0.</p>
                        ) : belowCost ? (
                          <p class="text-[11px] text-red-400">
                            El precio final queda por debajo del costo ({formatCurrency(p.cost)}). Ajusta el descuento.
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Nota + totales */}
            <div class="flex shrink-0 flex-col gap-3 border-t border-border pt-3">
              <Field label="Nota">
                <Textarea
                  value={note}
                  onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                  placeholder="Ej. Servicio OS-031, cliente, forma de pago..."
                />
              </Field>

              <div class="flex flex-col gap-1 rounded-xl border border-border bg-panel-2 px-4 py-3 text-sm">
                <div class="flex items-center justify-between text-muted">
                  <span>
                    Subtotal
                    {totalUnits > 0 ? <span class="text-faint"> · {formatNumber(totalUnits)} und.</span> : null}
                  </span>
                  <span class="tabular-nums text-fg">{formatCurrency(subtotal)}</span>
                </div>
                {discountTotal > 0 ? (
                  <div class="flex items-center justify-between text-muted">
                    <span>Descuentos</span>
                    <span class="tabular-nums text-fg">− {formatCurrency(discountTotal)}</span>
                  </div>
                ) : null}
                <div class="mt-1 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
                  <span class="text-fg">Total</span>
                  <span class="tabular-nums text-accent">{formatCurrency(total)}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </Modal>

      <SaleReceiptModal
        open={receipt != null}
        onClose={() => setReceipt(null)}
        items={receipt?.items ?? []}
        note={receipt?.note ?? ""}
        date={receipt?.date ?? ""}
        code={receipt?.code ?? null}
        saleCode={receipt?.saleCode}
      />
    </>
  );
}
