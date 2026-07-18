import { useEffect, useState } from "preact/hooks";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { discountAmountFor, type DiscountConfig, type DiscountType } from "@/shared/utils/discount";
import type { MovementType } from "@/shared/db/schema";
import { productDiscount, type ProductView } from "@/modules/products/types";
import { createMovement } from "../services/movementService";
import type { MovementDiscountMode, SaleInfo } from "../types";
import { SaleReceiptModal } from "./SaleReceiptModal";

interface ReceiptData {
  product: ProductView;
  note: string;
  date: string;
  sale: SaleInfo;
}

interface MovementFormModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductView[];
  defaultProductId?: number | null;
  onSaved: () => void;
}

const typeOptions: { value: MovementType; label: string }[] = [
  { value: "in", label: "Entrada" },
  { value: "out", label: "Salida" },
  { value: "adjustment", label: "Ajuste" },
];

const amountLabel: Record<MovementType, string> = {
  in: "Cantidad a ingresar",
  out: "Cantidad a retirar",
  adjustment: "Nuevo total (conteo físico)",
};

const discountModeOptions: { value: MovementDiscountMode; label: string }[] = [
  { value: "none", label: "Sin descuento" },
  { value: "product", label: "Del producto" },
  { value: "manual", label: "Manual" },
];

export function MovementFormModal({ open, onClose, products, defaultProductId, onSaved }: MovementFormModalProps) {
  const toast = useToast();
  const [productId, setProductId] = useState("");
  const [type, setType] = useState<MovementType>("in");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [discountMode, setDiscountMode] = useState<MovementDiscountMode>("none");
  const [manualType, setManualType] = useState<DiscountType>("percent");
  const [manualValue, setManualValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (open) {
      setProductId(defaultProductId ? String(defaultProductId) : "");
      setType("in");
      setAmount("");
      setNote("");
      setDiscountMode("none");
      setManualType("percent");
      setManualValue("");
    }
  }, [open, defaultProductId]);

  const selected = products.find((p) => p.id === Number(productId));
  const selectedUnit = selected ? unitShort[toUnit(selected.unit)] : "";
  const qtyNum = Number(amount) || 0;

  // Configuración de descuento según el modo (espeja la lógica del servicio).
  const discountConfig: DiscountConfig = (() => {
    if (type !== "out" || !selected) return { active: false, type: "percent", percent: 0, fixed: 0 };
    if (discountMode === "product") return { ...productDiscount(selected), active: true };
    if (discountMode === "manual") {
      const v = Number(manualValue) || 0;
      return { active: true, type: manualType, percent: manualType === "percent" ? v : 0, fixed: manualType === "amount" ? v : 0 };
    }
    return { active: false, type: "percent", percent: 0, fixed: 0 };
  })();

  const base = selected?.price ?? 0;
  const discountAmount = selected ? discountAmountFor(base, discountConfig) : 0;
  const finalUnit = Math.max(0, base - discountAmount);
  const belowCost = !!selected && discountAmount > 0 && finalUnit < selected.cost;
  const productHasDiscount = !!selected && discountAmountFor(selected.price, { ...productDiscount(selected), active: true }) > 0;
  // En una salida no se puede retirar más de lo que hay en stock.
  const insufficientStock = type === "out" && !!selected && qtyNum > selected.quantity;

  const save = async (e: Event) => {
    e.preventDefault();
    if (!productId) return toast.error("Selecciona un producto");
    const value = Number(amount);
    if (Number.isNaN(value) || (type !== "adjustment" && value <= 0)) {
      return toast.error("Ingresa una cantidad válida");
    }
    if (type === "out" && selected && value > selected.quantity) {
      return toast.error(`Stock insuficiente: solo hay ${formatNumber(selected.quantity)} ${selectedUnit} disponibles`);
    }
    if (belowCost) {
      return toast.error("El descuento deja el precio de venta por debajo del costo del producto");
    }
    setSaving(true);
    try {
      const sale = await createMovement({
        productId: Number(productId),
        type,
        amount: value,
        note,
        discountMode: type === "out" ? discountMode : "none",
        manualDiscountType: manualType,
        manualDiscountValue: Number(manualValue) || 0,
      });
      toast.success("Movimiento registrado");
      onSaved();
      // En una salida ofrecemos el recibo de venta imprimible.
      if (type === "out" && selected && sale) {
        setReceipt({ product: selected, note: note.trim(), date: new Date().toISOString(), sale });
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el movimiento");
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
        title="Registrar movimiento"
        subtitle="Entrada, salida o ajuste de stock"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving || insufficientStock || belowCost}>
              {saving ? "Guardando..." : "Registrar"}
            </Button>
          </>
        }
      >
        <form class="flex flex-col gap-4" onSubmit={save}>
          {/* Etiqueta a mano (no Field): el buscador es interactivo y un <label> reenviaría los clics. */}
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-muted">
              Producto<span class="text-red-400"> *</span>
            </span>
            <SearchableSelect
              options={products.map((p) => ({
                id: p.id,
                label: p.quantity <= 0 ? `${p.name} (stock en 0)` : `${p.name} (stock: ${p.quantity})`,
                // En salidas no se puede elegir un producto sin stock.
                disabled: type === "out" && p.quantity <= 0,
              }))}
              value={productId ? Number(productId) : null}
              onChange={(id) => setProductId(id ? String(id) : "")}
              placeholder="— Selecciona un producto —"
              searchPlaceholder="Buscar producto..."
              emptyLabel="No hay productos registrados"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-muted">Tipo de movimiento</span>
            <div class="grid grid-cols-3 gap-2">
              {typeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  class={cn(
                    "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                    type === opt.value
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-border bg-panel-2 text-muted hover:text-fg",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <Field
            label={amountLabel[type]}
            required
            hint={selected ? `Stock actual: ${formatNumber(selected.quantity)} ${selectedUnit}` : undefined}
            error={insufficientStock ? `Stock insuficiente: solo hay ${formatNumber(selected!.quantity)} ${selectedUnit}` : undefined}
          >
            <Input
              type="number"
              min="0"
              step="any"
              value={amount}
              onInput={(e) => setAmount((e.target as HTMLInputElement).value)}
              placeholder="0"
            />
          </Field>

          {/* Descuento: solo en salidas (ventas). */}
          {type === "out" ? (
            <div class="flex flex-col gap-3 rounded-lg border border-border bg-panel-2 p-3">
              <span class="text-xs font-medium text-muted">Descuento en la venta</span>
              <div class="grid grid-cols-3 gap-2">
                {discountModeOptions.map((opt) => {
                  const disabled = opt.value === "product" && !productHasDiscount;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      title={disabled ? "El producto no tiene descuento configurado" : undefined}
                      onClick={() => setDiscountMode(opt.value)}
                      class={cn(
                        "rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                        discountMode === opt.value
                          ? "border-accent bg-accent/15 text-accent"
                          : "border-border bg-panel text-muted hover:text-fg",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {discountMode === "manual" ? (
                <div class="grid grid-cols-2 gap-2">
                  <Field label="Tipo">
                    <Select value={manualType} onChange={(e) => setManualType((e.target as HTMLSelectElement).value as DiscountType)}>
                      <option value="percent">Porcentaje (%)</option>
                      <option value="amount">Monto fijo (COP)</option>
                    </Select>
                  </Field>
                  {manualType === "percent" ? (
                    <Field label="Descuento (%)">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={manualValue}
                        onInput={(e) => setManualValue((e.target as HTMLInputElement).value)}
                        placeholder="0"
                      />
                    </Field>
                  ) : (
                    <Field label="Descuento (COP)">
                      <CurrencyInput value={manualValue} onValueChange={setManualValue} />
                    </Field>
                  )}
                </div>
              ) : null}

              {selected ? (
                <div class="flex flex-col gap-1 rounded-lg border border-border bg-panel px-4 py-3 text-sm">
                  <div class="flex items-center justify-between text-muted">
                    <span>Precio unitario</span>
                    <span class="tabular-nums text-fg">{formatCurrency(base)}</span>
                  </div>
                  {discountAmount > 0 ? (
                    <div class="flex items-center justify-between text-muted">
                      <span>Descuento</span>
                      <span class="tabular-nums text-fg">− {formatCurrency(discountAmount)}</span>
                    </div>
                  ) : null}
                  <div class="mt-1 flex items-center justify-between border-t border-border pt-2 font-medium">
                    <span class="text-fg">Precio unitario final</span>
                    <span class={"tabular-nums " + (belowCost ? "text-red-400" : "text-accent")}>
                      {formatCurrency(finalUnit)}
                    </span>
                  </div>
                  {qtyNum > 0 ? (
                    <div class="flex items-center justify-between text-muted">
                      <span>Total ({formatNumber(qtyNum)} {selectedUnit})</span>
                      <span class="tabular-nums text-fg">{formatCurrency(Math.round(finalUnit * qtyNum))}</span>
                    </div>
                  ) : null}
                  {belowCost ? (
                    <p class="text-xs text-red-400">
                      El precio final queda por debajo del costo ({formatCurrency(selected.cost)}). Ajusta el descuento.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <Field label="Nota">
            <Textarea value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} placeholder="Ej. Servicio OS-031, compra, conteo físico..." />
          </Field>
        </form>
      </Modal>

      <SaleReceiptModal
        open={receipt != null}
        onClose={() => setReceipt(null)}
        product={receipt?.product ?? null}
        note={receipt?.note ?? ""}
        date={receipt?.date ?? ""}
        sale={receipt?.sale ?? null}
      />
    </>
  );
}
