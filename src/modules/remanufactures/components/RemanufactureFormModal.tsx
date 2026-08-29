import { useEffect, useRef, useState } from "preact/hooks";
import { Plus, Trash2 } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { ImageInput } from "@/shared/components/ui/ImageInput";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatNumber, todayISO } from "@/shared/utils/format";
import { discountAmountFor, type DiscountConfig, type DiscountType } from "@/shared/utils/discount";
import {
  loadRoundingPref,
  maxProfitPercent,
  PROFIT_MODE_HINT,
  PROFIT_MODE_LABEL,
  priceFromProfit,
  ROUNDING_STEPS,
  saveRoundingPref,
  type ProfitMode,
  type RoundingConfig,
} from "@/shared/utils/pricing";
import type { RemanufactureStatus } from "@/shared/db/schema";
import type { ProductView } from "@/modules/products/types";
import {
  createRemanufacture,
  updateRemanufacture,
  type RemanufactureInput,
} from "../services/remanufactureService";
import type { RemanufactureView } from "../types";

interface RemanufactureFormModalProps {
  open: boolean;
  onClose: () => void;
  remanufacture: RemanufactureView | null;
  products: ProductView[];
  onSaved: () => void;
}

interface MaterialRow {
  key: number;
  productId: string;
  description: string;
  quantity: string;
  unitCost: string;
}

interface FormState {
  name: string;
  baseProductId: string;
  employeeName: string;
  laborCost: string;
  salePrice: string;
  profitPct: string;
  profitMode: ProfitMode;
  discountActive: boolean;
  discountType: DiscountType;
  discountPercent: string;
  discountFixed: string;
  status: string;
  entryDate: string;
  notes: string;
  image: string | null;
}

const emptyForm = (): FormState => ({
  name: "",
  baseProductId: "",
  employeeName: "",
  laborCost: "",
  salePrice: "",
  profitPct: "",
  profitMode: "margin",
  discountActive: false,
  discountType: "percent",
  discountPercent: "0",
  discountFixed: "",
  status: "in_process",
  entryDate: todayISO(),
  notes: "",
  image: null,
});

const fromRemanufacture = (r: RemanufactureView): FormState => ({
  name: r.name,
  baseProductId: r.baseProductId?.toString() ?? "",
  employeeName: r.employeeName ?? "",
  laborCost: String(r.laborCost),
  salePrice: String(r.salePrice),
  profitPct: r.profitPercent ? String(r.profitPercent) : "",
  profitMode: r.profitMode ?? "margin",
  discountActive: r.discountActive,
  discountType: r.discountType,
  discountPercent: String(r.discountPercent ?? 0),
  discountFixed: r.discountFixed ? String(r.discountFixed) : "",
  status: r.status,
  entryDate: r.entryDate ?? "",
  notes: r.notes ?? "",
  image: r.image ?? null,
});

export function RemanufactureFormModal({ open, onClose, remanufacture, products, onSaved }: RemanufactureFormModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(emptyForm());
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  // Comodidad de captura, no dato del remanufacturado: se recuerda entre sesiones.
  const [rounding, setRounding] = useState<RoundingConfig>(loadRoundingPref);
  const [saving, setSaving] = useState(false);
  const rowKey = useRef(0);
  const isEdit = remanufacture != null;

  const newRow = (init?: Partial<MaterialRow>): MaterialRow => ({
    key: rowKey.current++,
    productId: "",
    description: "",
    quantity: "1",
    unitCost: "",
    ...init,
  });

  useEffect(() => {
    if (!open) return;
    if (remanufacture) {
      setForm(fromRemanufacture(remanufacture));
      setMaterials(
        remanufacture.materials.map((m) =>
          newRow({
            productId: m.productId?.toString() ?? "",
            description: m.description,
            quantity: String(m.quantity),
            unitCost: String(m.unitCost),
          }),
        ),
      );
    } else {
      setForm(emptyForm());
      setMaterials([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, remanufacture]);

  const set = (key: keyof FormState) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));

  // Para CurrencyInput: recibe los dígitos crudos y los guarda tal cual.
  const setVal = (key: keyof FormState) => (raw: string) =>
    setForm((prev) => ({ ...prev, [key]: raw }));

  const setRow = (key: number, patch: Partial<MaterialRow>) =>
    setMaterials((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const onPickProduct = (key: number, value: string) => {
    if (!value) {
      setRow(key, { productId: "" });
      return;
    }
    const product = products.find((p) => p.id === Number(value));
    setRow(key, {
      productId: value,
      // Se precarga nombre + descripción: el cliente distingue las piezas por la descripción.
      description: product ? [product.name, product.description?.trim()].filter(Boolean).join(" · ") : "",
      unitCost: product ? String(product.cost) : "",
    });
  };

  const addRow = () => setMaterials((prev) => [...prev, newRow()]);
  const removeRow = (key: number) => setMaterials((prev) => prev.filter((r) => r.key !== key));

  const num = (v: string) => Number(v) || 0;
  const materialsCost = materials.reduce((sum, m) => sum + num(m.quantity) * num(m.unitCost), 0);
  const totalCost = materialsCost + num(form.laborCost);
  const salePrice = num(form.salePrice);
  const discountConfig: DiscountConfig = {
    active: form.discountActive,
    type: form.discountType,
    percent: num(form.discountPercent),
    fixed: num(form.discountFixed),
  };
  const discountAmount = discountAmountFor(salePrice, discountConfig);
  const finalSale = Math.max(0, salePrice - discountAmount);
  const profit = finalSale - totalCost;
  // El precio de venta final (con descuento) no puede quedar por debajo del costo total.
  const belowCost = salePrice > 0 && finalSale < totalCost;

  // Calcular el precio de venta con el modo elegido (margen sobre la venta o recargo sobre el costo).
  const maxPct = maxProfitPercent(form.profitMode);
  const previewPrice = priceFromProfit(totalCost, num(form.profitPct), form.profitMode, rounding);
  const applyProfit = () => {
    if (totalCost <= 0) {
      toast.error("Primero registra el costo (materiales y/o mano de obra)");
      return;
    }
    if (previewPrice == null) {
      toast.error(
        maxPct == null ? "El porcentaje no puede ser negativo" : `El margen debe estar entre 0 y ${maxPct} %`,
      );
      return;
    }
    setForm((prev) => ({ ...prev, salePrice: String(previewPrice) }));
  };

  const updateRounding = (patch: Partial<RoundingConfig>) => {
    setRounding((prev) => {
      const next = { ...prev, ...patch };
      saveRoundingPref(next);
      return next;
    });
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("El nombre del producto remanufacturado es obligatorio");
      return;
    }
    const cleanMaterials = materials
      .map((m) => ({
        productId: m.productId ? Number(m.productId) : null,
        description: m.description.trim(),
        quantity: num(m.quantity),
        unitCost: num(m.unitCost),
      }))
      .filter((m) => m.description || m.quantity > 0 || m.unitCost > 0);

    const incomplete = cleanMaterials.find((m) => !m.description);
    if (incomplete) {
      toast.error("Cada material debe tener una descripción");
      return;
    }

    if (belowCost) {
      toast.error(
        form.discountActive
          ? "El descuento deja el precio de venta por debajo del costo total"
          : "El precio de venta no puede ser menor al costo total (materiales + mano de obra)",
      );
      return;
    }

    const payload: RemanufactureInput = {
      name: form.name.trim(),
      baseProductId: form.baseProductId ? Number(form.baseProductId) : null,
      employeeName: form.employeeName.trim() || null,
      laborCost: num(form.laborCost),
      salePrice: num(form.salePrice),
      profitPercent: num(form.profitPct),
      profitMode: form.profitMode,
      discountActive: form.discountActive,
      discountType: form.discountType,
      discountPercent: num(form.discountPercent),
      discountFixed: num(form.discountFixed),
      status: form.status as RemanufactureStatus,
      notes: form.notes.trim() || null,
      image: form.image,
      entryDate: form.entryDate || null,
      materials: cleanMaterials,
    };

    setSaving(true);
    try {
      if (isEdit) {
        await updateRemanufacture(remanufacture.id, payload);
        toast.success("Remanufactura actualizada");
      } else {
        await createRemanufacture(payload);
        toast.success("Remanufactura creada");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error("No se pudo guardar la remanufactura");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Editar remanufactura" : "Nueva remanufactura"}
      subtitle={isEdit ? remanufacture?.name : "Registra un producto remanufacturado o reparado"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear remanufactura"}
          </Button>
        </>
      }
    >
      <form class="flex flex-col gap-5" onSubmit={submit}>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Foto del producto remanufacturado" class="sm:col-span-2">
            <ImageInput
              value={form.image}
              onChange={(img) => setForm((prev) => ({ ...prev, image: img }))}
              shape="wide"
              maxSize={480}
              hint="Opcional. JPG o PNG. Se guarda dentro de la base de datos."
            />
          </Field>

          <Field label="Nombre del producto remanufacturado" required class="sm:col-span-2">
            <Input value={form.name} onInput={set("name")} placeholder="Ej. Bomba hidráulica reparada" autofocus />
          </Field>

          {/* Etiqueta a mano (no Field): el buscador es interactivo y un <label> reenviaría los clics. */}
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-muted">Producto base (opcional)</span>
            <SearchableSelect
              options={products.map((p) => ({ id: p.id, label: p.name, sublabel: p.description }))}
              value={form.baseProductId ? Number(form.baseProductId) : null}
              onChange={(id) => setForm((prev) => ({ ...prev, baseProductId: id ? String(id) : "" }))}
              placeholder="— Sin producto base —"
              clearLabel="— Sin producto base —"
              searchPlaceholder="Buscar producto..."
            />
            <span class="text-xs text-faint">Pieza original del inventario que se remanufactura</span>
          </div>

          <Field label="Empleado que realiza la reparación">
            <Input value={form.employeeName} onInput={set("employeeName")} placeholder="Ej. Carlos Ruiz" />
          </Field>

          <Field label="Estado">
            <Select value={form.status} onChange={set("status")}>
              <option value="in_process">En proceso</option>
              <option value="finished">Terminado</option>
            </Select>
          </Field>

          <Field label="Fecha">
            <Input type="date" value={form.entryDate} onInput={set("entryDate")} />
          </Field>
        </div>

        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-muted">Materiales utilizados</span>
            <Button type="button" variant="secondary" size="sm" onClick={addRow}>
              <Plus size={14} />
              Agregar material
            </Button>
          </div>

          {materials.length === 0 ? (
            <p class="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-faint">
              Sin materiales. Agrega piezas del inventario o materiales manuales.
            </p>
          ) : (
            <div class="flex flex-col gap-2">
              <div class="hidden gap-2 px-1 text-[11px] uppercase tracking-wide text-faint sm:grid sm:grid-cols-[1fr_1.4fr_72px_110px_110px_32px]">
                <span>Material</span>
                <span>Descripción</span>
                <span class="text-center">Cant.</span>
                <span class="text-right">Costo unit.</span>
                <span class="text-right">Subtotal</span>
                <span />
              </div>
              {materials.map((m) => (
                <div key={m.key} class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_72px_110px_110px_32px] sm:items-center">
                  <SearchableSelect
                    options={products.map((p) => ({ id: p.id, label: p.name, sublabel: p.description }))}
                    value={m.productId ? Number(m.productId) : null}
                    onChange={(id) => onPickProduct(m.key, id ? String(id) : "")}
                    placeholder="— Material manual —"
                    clearLabel="— Material manual —"
                    searchPlaceholder="Buscar producto..."
                  />
                  <Input
                    value={m.description}
                    onInput={(e) => setRow(m.key, { description: (e.target as HTMLInputElement).value })}
                    placeholder="Descripción del material"
                  />
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    class="text-center"
                    value={m.quantity}
                    onInput={(e) => setRow(m.key, { quantity: (e.target as HTMLInputElement).value })}
                  />
                  <CurrencyInput
                    class="text-right"
                    value={m.unitCost}
                    onValueChange={(raw) => setRow(m.key, { unitCost: raw })}
                  />
                  <span class="px-1 text-right text-sm tabular-nums text-fg">
                    {formatCurrency(num(m.quantity) * num(m.unitCost))}
                  </span>
                  <button
                    type="button"
                    title="Quitar material"
                    aria-label="Quitar material"
                    onClick={() => removeRow(m.key)}
                    class="flex h-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-red-400"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Mano de obra (COP)" hint="Valor del trabajo del empleado" class="sm:col-span-2">
            <CurrencyInput value={form.laborCost} onValueChange={setVal("laborCost")} />
          </Field>

          {/* Cálculo del precio: margen sobre la venta o recargo sobre el costo total, con redondeo opcional. */}
          <div class="flex flex-col gap-3 rounded-lg border border-border bg-panel-2 p-3 sm:col-span-2">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Tipo de ganancia" hint={PROFIT_MODE_HINT[form.profitMode]}>
                <Select value={form.profitMode} onChange={set("profitMode")}>
                  <option value="margin">{PROFIT_MODE_LABEL.margin}</option>
                  <option value="markup">{PROFIT_MODE_LABEL.markup}</option>
                </Select>
              </Field>

              <Field label={`${PROFIT_MODE_LABEL[form.profitMode]} (%)`}>
                <div class="flex gap-2">
                  <Input
                    type="number"
                    min="0"
                    max={maxPct == null ? undefined : String(maxPct)}
                    step="1"
                    class="flex-1"
                    value={form.profitPct}
                    onInput={set("profitPct")}
                    placeholder="Ej. 10"
                  />
                  <Button type="button" variant="secondary" onClick={applyProfit} disabled={totalCost <= 0}>
                    Calcular
                  </Button>
                </div>
              </Field>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <label class="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  class="h-4 w-4 accent-accent"
                  checked={rounding.active}
                  onChange={(e) => updateRounding({ active: (e.target as HTMLInputElement).checked })}
                />
                <span class="text-sm font-medium text-fg">Redondear el precio</span>
              </label>

              {rounding.active ? (
                <div class="w-48">
                  <Select
                    value={String(rounding.step)}
                    onChange={(e) => updateRounding({ step: Number((e.target as HTMLSelectElement).value) })}
                  >
                    {ROUNDING_STEPS.map((step) => (
                      <option key={step} value={String(step)}>
                        Al múltiplo de {formatNumber(step)}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
            </div>

            <p class="text-xs text-muted">
              {previewPrice != null
                ? `${PROFIT_MODE_LABEL[form.profitMode]} del ${formatNumber(num(form.profitPct))} % sobre un costo total de ${formatCurrency(totalCost)} → ${formatCurrency(previewPrice)}${rounding.active ? ` (redondeado hacia arriba al múltiplo de ${formatNumber(rounding.step)})` : ""}. Presiona Calcular para llevarlo al precio de venta.`
                : "Registra el costo y el porcentaje para calcular el precio de venta."}
            </p>
          </div>

          <Field
            label="Precio de venta (COP)"
            class="sm:col-span-2"
            hint="No puede ser menor al costo total (materiales + mano de obra)"
            error={
              belowCost
                ? form.discountActive
                  ? "Con el descuento, el precio final queda por debajo del costo total"
                  : "El precio de venta no puede ser menor al costo total"
                : undefined
            }
          >
            <CurrencyInput value={form.salePrice} onValueChange={setVal("salePrice")} />
          </Field>

          {/* Descuento: activo/inactivo, por porcentaje o monto fijo. */}
          <div class="flex flex-col gap-3 rounded-lg border border-border bg-panel-2 p-3 sm:col-span-2">
            <label class="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                class="h-4 w-4 accent-accent"
                checked={form.discountActive}
                onChange={(e) => setForm((prev) => ({ ...prev, discountActive: (e.target as HTMLInputElement).checked }))}
              />
              <span class="text-sm font-medium text-fg">Aplicar descuento</span>
            </label>
            {form.discountActive ? (
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Tipo de descuento">
                  <Select value={form.discountType} onChange={set("discountType")}>
                    <option value="percent">Porcentaje (%)</option>
                    <option value="amount">Monto fijo (COP)</option>
                  </Select>
                </Field>
                {form.discountType === "percent" ? (
                  <Field label="Descuento (%)" hint="0 a 100">
                    <Input type="number" min="0" max="100" step="0.5" value={form.discountPercent} onInput={set("discountPercent")} placeholder="0" />
                  </Field>
                ) : (
                  <Field label="Descuento (COP)">
                    <CurrencyInput value={form.discountFixed} onValueChange={setVal("discountFixed")} />
                  </Field>
                )}
              </div>
            ) : null}
          </div>

          <Field label="Notas" class="sm:col-span-2">
            <Textarea value={form.notes} onInput={set("notes")} placeholder="Detalles de la reparación, repuestos pendientes, etc." />
          </Field>
        </div>

        <div class="flex flex-col gap-1.5 rounded-lg border border-border bg-panel-2 px-4 py-3 text-sm">
          <div class="flex items-center justify-between text-muted">
            <span>Costo de materiales</span>
            <span class="tabular-nums text-fg">{formatCurrency(materialsCost)}</span>
          </div>
          <div class="flex items-center justify-between text-muted">
            <span>Mano de obra</span>
            <span class="tabular-nums text-fg">{formatCurrency(num(form.laborCost))}</span>
          </div>
          <div class="mt-1 flex items-center justify-between border-t border-border pt-2 font-medium">
            <span class="text-fg">Costo total</span>
            <span class="tabular-nums text-accent">{formatCurrency(totalCost)}</span>
          </div>
          {form.discountActive && salePrice > 0 ? (
            <>
              <div class="mt-1 flex items-center justify-between border-t border-border pt-2 text-muted">
                <span>Precio de venta</span>
                <span class="tabular-nums text-fg">{formatCurrency(salePrice)}</span>
              </div>
              <div class="flex items-center justify-between text-muted">
                <span>Descuento</span>
                <span class="tabular-nums text-fg">− {formatCurrency(discountAmount)}</span>
              </div>
              <div class="flex items-center justify-between text-muted">
                <span>Precio de venta final</span>
                <span class="tabular-nums text-fg">{formatCurrency(finalSale)}</span>
              </div>
            </>
          ) : null}
          {salePrice > 0 ? (
            <div class="flex items-center justify-between text-muted">
              <span>Ganancia (venta final − costo total)</span>
              <span class={cn("tabular-nums", profit < 0 ? "text-red-400" : "text-emerald-400")}>
                {formatCurrency(profit)}
              </span>
            </div>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
