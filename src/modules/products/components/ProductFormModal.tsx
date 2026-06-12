import { useEffect, useState } from "preact/hooks";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { useToast } from "@/shared/components/ui/Toast";
import { todayISO } from "@/shared/utils/format";
import type { Brand, Category, NewProduct, Supplier } from "@/shared/db/schema";
import { createProduct, updateProduct } from "../services/productService";
import type { ProductView } from "../types";

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  product: ProductView | null;
  categories: Category[];
  brands: Brand[];
  suppliers: Supplier[];
  onSaved: () => void;
}

interface FormState {
  name: string;
  brandId: string;
  categoryId: string;
  supplierId: string;
  price: string;
  cost: string;
  quantity: string;
  minStock: string;
  shelfLocation: string;
  entryDate: string;
  manualCode: string;
  barcode: string;
  internalCode: string;
}

const empty = (): FormState => ({
  name: "",
  brandId: "",
  categoryId: "",
  supplierId: "",
  price: "",
  cost: "",
  quantity: "0",
  minStock: "0",
  shelfLocation: "",
  entryDate: todayISO(),
  manualCode: "",
  barcode: "",
  internalCode: "",
});

const fromProduct = (p: ProductView): FormState => ({
  name: p.name,
  brandId: p.brandId?.toString() ?? "",
  categoryId: p.categoryId?.toString() ?? "",
  supplierId: p.supplierId?.toString() ?? "",
  price: String(p.price),
  cost: String(p.cost),
  quantity: String(p.quantity),
  minStock: String(p.minStock),
  shelfLocation: p.shelfLocation ?? "",
  entryDate: p.entryDate ?? "",
  manualCode: p.manualCode ?? "",
  barcode: p.barcode ?? "",
  internalCode: p.internalCode ?? "",
});

export function ProductFormModal({ open, onClose, product, categories, brands, suppliers, onSaved }: ProductFormModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(empty());
  const [saving, setSaving] = useState(false);
  const isEdit = product != null;

  useEffect(() => {
    if (open) setForm(product ? fromProduct(product) : empty());
  }, [open, product]);

  const set = (key: keyof FormState) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));

  const setRaw = (key: keyof FormState) => (raw: string) =>
    setForm((prev) => ({ ...prev, [key]: raw }));

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("El nombre del producto es obligatorio");
      return;
    }
    const payload: NewProduct = {
      name: form.name.trim(),
      brandId: form.brandId ? Number(form.brandId) : null,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      supplierId: form.supplierId ? Number(form.supplierId) : null,
      price: Number(form.price) || 0,
      cost: Number(form.cost) || 0,
      quantity: Number(form.quantity) || 0,
      minStock: Number(form.minStock) || 0,
      shelfLocation: form.shelfLocation.trim() || null,
      entryDate: form.entryDate || null,
      manualCode: form.manualCode.trim() || null,
      barcode: form.barcode.trim() || null,
      internalCode: form.internalCode.trim() || null,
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
        <Field label="Nombre del producto" required class="sm:col-span-2">
          <Input value={form.name} onInput={set("name")} placeholder="Ej. Filtro de aceite hidráulico" autofocus />
        </Field>

        <Field label="Marca">
          <Select value={form.brandId} onChange={set("brandId")}>
            <option value="">— Sin marca —</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Categoría">
          <Select value={form.categoryId} onChange={set("categoryId")}>
            <option value="">— Sin categoría —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Precio de venta (COP)">
          <CurrencyInput value={form.price} onValueChange={setRaw("price")} />
        </Field>

        <Field label="Costo (COP)">
          <CurrencyInput value={form.cost} onValueChange={setRaw("cost")} />
        </Field>

        <Field label="Cantidad disponible">
          <Input type="number" min="0" step="1" value={form.quantity} onInput={set("quantity")} />
        </Field>

        <Field label="Stock mínimo">
          <Input type="number" min="0" step="1" value={form.minStock} onInput={set("minStock")} />
        </Field>

        <Field label="Ubicación por estante">
          <Input value={form.shelfLocation} onInput={set("shelfLocation")} placeholder="Ej. A-01" />
        </Field>

        <Field label="Fecha de ingreso">
          <Input type="date" value={form.entryDate} onInput={set("entryDate")} />
        </Field>

        <Field label="Proveedor" class="sm:col-span-2">
          <Select value={form.supplierId} onChange={set("supplierId")}>
            <option value="">— Sin proveedor —</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Código manual" hint="Identificación interna escrita a mano">
          <Input value={form.manualCode} onInput={set("manualCode")} placeholder="Ej. F-1023" />
        </Field>

        <Field label="Código de barras" hint="Compatible con lector de códigos">
          <Input value={form.barcode} onInput={set("barcode")} placeholder="Escanea o escribe el código" />
        </Field>

        <Field
          label="Código interno"
          hint={isEdit ? undefined : "Se genera automáticamente si lo dejas vacío"}
          class="sm:col-span-2"
        >
          <Input value={form.internalCode} onInput={set("internalCode")} placeholder="INV-00000" />
        </Field>
      </form>
    </Modal>
  );
}
