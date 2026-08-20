import { useEffect, useState } from "preact/hooks";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { SearchableField } from "@/shared/components/ui/SearchableSelect";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { ImageInput } from "@/shared/components/ui/ImageInput";
import { useToast } from "@/shared/components/ui/Toast";
import { formatCurrency, formatNumber, todayISO } from "@/shared/utils/format";
import { PRODUCT_UNITS, unitLabel, toUnit } from "@/shared/utils/units";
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
import type { Brand, Category, InventoryKind, NewProduct, Supplier } from "@/shared/db/schema";
import { createProduct, updateProduct } from "../services/productService";
import type { ProductView } from "../types";

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  product: ProductView | null;
  categories: Category[];
  brands: Brand[];
  suppliers: Supplier[];
  /** Inventario al que se asigna un producto nuevo. */
  inventory: InventoryKind;
  onSaved: () => void;
}

interface FormState {
  name: string;
  description: string;
  brandId: string;
  categoryId: string;
  supplierId: string;
  price: string;
  discountActive: boolean;
  discountType: DiscountType;
  discountPercent: string;
  discountFixed: string;
  cost: string;
  profitPercent: string;
  profitMode: ProfitMode;
  quantity: string;
  minStock: string;
  unit: string;
  shelfLocation: string;
  entryDate: string;
  code: string;
  barcode: string;
  image: string | null;
}

const empty = (): FormState => ({
  name: "",
  description: "",
  brandId: "",
  categoryId: "",
  supplierId: "",
  price: "",
  discountActive: false,
  discountType: "percent",
  discountPercent: "0",
  discountFixed: "",
  cost: "",
  profitPercent: "",
  profitMode: "margin",
  quantity: "0",
  minStock: "0",
  unit: "unidad",
  shelfLocation: "",
  entryDate: todayISO(),
  code: "",
  barcode: "",
  image: null,
});

const fromProduct = (p: ProductView): FormState => ({
  name: p.name,
  description: p.description ?? "",
  brandId: p.brandId?.toString() ?? "",
  categoryId: p.categoryId?.toString() ?? "",
  supplierId: p.supplierId?.toString() ?? "",
  price: String(p.price),
  discountActive: p.discountActive,
  discountType: p.discountType,
  discountPercent: String(p.discountPercent ?? 0),
  discountFixed: p.discountFixed ? String(p.discountFixed) : "",
  cost: String(p.cost),
  profitPercent: p.profitPercent ? String(p.profitPercent) : "",
  profitMode: p.profitMode ?? "margin",
  quantity: String(p.quantity),
  minStock: String(p.minStock),
  unit: toUnit(p.unit),
  shelfLocation: p.shelfLocation ?? "",
  entryDate: p.entryDate ?? "",
  code: p.internalCode ?? "",
  barcode: p.barcode ?? "",
  image: p.image ?? null,
});

export function ProductFormModal({ open, onClose, product, categories, brands, suppliers, inventory, onSaved }: ProductFormModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(empty());
  // Comodidad de captura, no dato del producto: se recuerda entre sesiones.
  const [rounding, setRounding] = useState<RoundingConfig>(loadRoundingPref);
  const [saving, setSaving] = useState(false);
  const isEdit = product != null;

  useEffect(() => {
    if (open) setForm(product ? fromProduct(product) : empty());
  }, [open, product]);

  const set = (key: keyof FormState) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));

  const setRaw = (key: keyof FormState) => (raw: string) =>
    setForm((prev) => ({ ...prev, [key]: raw }));

  const priceNum = Number(form.price) || 0;
  const costNum = Number(form.cost) || 0;
  const profitPctNum = Number(form.profitPercent) || 0;

  const discountConfig: DiscountConfig = {
    active: form.discountActive,
    type: form.discountType,
    percent: Number(form.discountPercent) || 0,
    fixed: Number(form.discountFixed) || 0,
  };
  const discountAmount = discountAmountFor(priceNum, discountConfig);
  const finalPrice = Math.max(0, priceNum - discountAmount);
  // El descuento activo no puede dejar el precio de venta por debajo del costo.
  const discountBelowCost = form.discountActive && priceNum > 0 && finalPrice < costNum;

  // Calcular el precio de venta con el modo elegido (margen sobre la venta o recargo sobre el costo).
  const maxPct = maxProfitPercent(form.profitMode);
  const previewPrice = priceFromProfit(costNum, profitPctNum, form.profitMode, rounding);
  const applyProfit = () => {
    if (costNum <= 0) {
      toast.error("Primero ingresa el costo del producto");
      return;
    }
    if (previewPrice == null) {
      toast.error(
        maxPct == null
          ? "El porcentaje no puede ser negativo"
          : `El margen debe estar entre 0 y ${maxPct} %`,
      );
      return;
    }
    setForm((prev) => ({ ...prev, price: String(previewPrice) }));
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
      toast.error("El nombre del producto es obligatorio");
      return;
    }
    if (form.discountActive && form.discountType === "percent" && (discountConfig.percent < 0 || discountConfig.percent > 100)) {
      toast.error("El descuento debe estar entre 0 y 100 %");
      return;
    }
    if (discountBelowCost) {
      toast.error("El descuento deja el precio de venta por debajo del costo");
      return;
    }
    const payload: NewProduct = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      brandId: form.brandId ? Number(form.brandId) : null,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      supplierId: form.supplierId ? Number(form.supplierId) : null,
      price: priceNum,
      discountActive: form.discountActive,
      discountType: form.discountType,
      discountPercent: discountConfig.percent,
      discountFixed: discountConfig.fixed,
      cost: costNum,
      profitPercent: profitPctNum,
      profitMode: form.profitMode,
      quantity: Number(form.quantity) || 0,
      minStock: Number(form.minStock) || 0,
      unit: form.unit,
      shelfLocation: form.shelfLocation.trim() || null,
      entryDate: form.entryDate || null,
      internalCode: form.code.trim() || null,
      barcode: form.barcode.trim() || null,
      image: form.image,
      inventory: isEdit ? product.inventory : inventory,
    };

    setSaving(true);
    try {
      if (isEdit) {
        await updateProduct(product.id, payload);
        toast.success("Producto actualizado");
      } else {
        await createProduct(payload);
        toast.success("Producto creado");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error("No se pudo guardar el producto");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Editar producto" : "Nuevo producto"}
      subtitle={isEdit ? product?.name : "Registra un nuevo producto en el inventario"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Guardando..." : isEdit ? "Guardar cambios" : "Crear producto"}
          </Button>
        </>
      }
    >
      <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={submit}>
        <Field
          label="Código"
          hint={isEdit ? "Identificación del producto" : "Escríbelo o déjalo vacío para asignar uno (INV-00000)"}
          class="sm:col-span-2"
        >
          <Input value={form.code} onInput={set("code")} placeholder="Ej. F-1023 o INV-00001" autofocus />
        </Field>

        <Field label="Nombre del producto" required class="sm:col-span-2">
          <Input value={form.name} onInput={set("name")} placeholder="Ej. Filtro de aceite hidráulico" />
        </Field>

        <Field label="Descripción" hint="Detalle largo del producto (opcional)" class="sm:col-span-2">
          <Textarea
            value={form.description}
            onInput={set("description")}
            placeholder="Especificaciones, compatibilidad, medidas, observaciones..."
            rows={3}
          />
        </Field>

        <SearchableField
          label="Marca"
          options={brands.map((b) => ({ id: String(b.id), label: b.name }))}
          value={form.brandId || null}
          onChange={(id) => setRaw("brandId")(id == null ? "" : String(id))}
          clearLabel="— Sin marca —"
          searchPlaceholder="Buscar marca..."
        />

        <SearchableField
          label="Categoría"
          options={categories.map((c) => ({ id: String(c.id), label: c.name }))}
          value={form.categoryId || null}
          onChange={(id) => setRaw("categoryId")(id == null ? "" : String(id))}
          clearLabel="— Sin categoría —"
          searchPlaceholder="Buscar categoría..."
        />

        <SearchableField
          label="Proveedor"
          class="sm:col-span-2"
          options={suppliers.map((s) => ({ id: String(s.id), label: s.name }))}
          value={form.supplierId || null}
          onChange={(id) => setRaw("supplierId")(id == null ? "" : String(id))}
          clearLabel="— Sin proveedor —"
          searchPlaceholder="Buscar proveedor..."
        />

        <Field label="Costo (COP)" class="sm:col-span-2">
          <CurrencyInput value={form.cost} onValueChange={setRaw("cost")} />
        </Field>

        {/* Cálculo del precio: margen sobre la venta o recargo sobre el costo, con redondeo opcional. */}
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
                  value={form.profitPercent}
                  onInput={set("profitPercent")}
                  placeholder="Ej. 30"
                />
                <Button type="button" variant="secondary" onClick={applyProfit} disabled={costNum <= 0}>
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
              ? `${PROFIT_MODE_LABEL[form.profitMode]} del ${formatNumber(profitPctNum)} % sobre un costo de ${formatCurrency(costNum)} → ${formatCurrency(previewPrice)}${rounding.active ? ` (redondeado hacia arriba al múltiplo de ${formatNumber(rounding.step)})` : ""}. Presiona Calcular para llevarlo al precio de venta.`
              : "Ingresa el costo y el porcentaje para calcular el precio de venta."}
          </p>
        </div>

        <Field label="Precio de venta (COP)" class="sm:col-span-2">
          <CurrencyInput value={form.price} onValueChange={setRaw("price")} />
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
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={form.discountPercent}
                    onInput={set("discountPercent")}
                    placeholder="0"
                  />
                </Field>
              ) : (
                <Field label="Descuento (COP)">
                  <CurrencyInput value={form.discountFixed} onValueChange={setRaw("discountFixed")} />
                </Field>
              )}

              <div class="flex flex-col gap-1.5 rounded-lg border border-border bg-panel px-4 py-3 text-sm sm:col-span-2">
                <div class="flex items-center justify-between text-muted">
                  <span>Valor del descuento</span>
                  <span class="tabular-nums text-fg">− {formatCurrency(discountAmount)}</span>
                </div>
                <div class="mt-1 flex items-center justify-between border-t border-border pt-2 font-medium">
                  <span class="text-fg">Precio final de venta</span>
                  <span class={"tabular-nums " + (discountBelowCost ? "text-red-400" : "text-accent")}>
                    {formatCurrency(finalPrice)}
                  </span>
                </div>
                {discountBelowCost ? (
                  <p class="text-xs text-red-400">
                    El precio final queda por debajo del costo ({formatCurrency(costNum)}). Ajusta el descuento.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <Field label="Unidad de medida">
          <Select value={form.unit} onChange={set("unit")}>
            {PRODUCT_UNITS.map((u) => (
              <option key={u} value={u}>
                {unitLabel[u]}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Cantidad disponible" hint="Admite decimales (ej. 2,5)">
          <Input type="number" min="0" step="any" value={form.quantity} onInput={set("quantity")} />
        </Field>

        <Field label="Stock mínimo">
          <Input type="number" min="0" step="any" value={form.minStock} onInput={set("minStock")} />
        </Field>

        <Field label="Ubicación por estante">
          <Input value={form.shelfLocation} onInput={set("shelfLocation")} placeholder="Ej. A-01" />
        </Field>

        <Field label="Fecha de ingreso">
          <Input type="date" value={form.entryDate} onInput={set("entryDate")} />
        </Field>

        <Field label="Código de barras" hint="Compatible con lector de códigos" class="sm:col-span-2">
          <Input value={form.barcode} onInput={set("barcode")} placeholder="Escanea o escribe el código" />
        </Field>

        <Field label="Foto del producto" class="sm:col-span-2">
          <ImageInput
            value={form.image}
            onChange={(img) => setForm((prev) => ({ ...prev, image: img }))}
            shape="wide"
            maxSize={480}
            hint="JPG o PNG. Se guarda dentro de la base de datos."
          />
        </Field>
      </form>
    </Modal>
  );
}
