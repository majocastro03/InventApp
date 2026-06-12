import { useEffect, useRef, useState } from "preact/hooks";
import { Plus, Trash2 } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { useToast } from "@/shared/components/ui/Toast";
import { formatCurrency, todayISO } from "@/shared/utils/format";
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
  status: string;
  entryDate: string;
  notes: string;
}

const emptyForm = (): FormState => ({
  name: "",
  baseProductId: "",
  employeeName: "",
  laborCost: "",
  salePrice: "",
  status: "in_process",
  entryDate: todayISO(),
  notes: "",
});

const fromRemanufacture = (r: RemanufactureView): FormState => ({
  name: r.name,
  baseProductId: r.baseProductId?.toString() ?? "",
  employeeName: r.employeeName ?? "",
  laborCost: String(r.laborCost),
  salePrice: String(r.salePrice),
  status: r.status,
  entryDate: r.entryDate ?? "",
  notes: r.notes ?? "",
});

export function RemanufactureFormModal({ open, onClose, remanufacture, products, onSaved }: RemanufactureFormModalProps) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(emptyForm());
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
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
      description: product?.name ?? "",
      unitCost: product ? String(product.cost) : "",
    });
  };

  const addRow = () => setMaterials((prev) => [...prev, newRow()]);
  const removeRow = (key: number) => setMaterials((prev) => prev.filter((r) => r.key !== key));

  const num = (v: string) => Number(v) || 0;
  const materialsCost = materials.reduce((sum, m) => sum + num(m.quantity) * num(m.unitCost), 0);
  const totalCost = materialsCost + num(form.laborCost);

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

    const payload: RemanufactureInput = {
      name: form.name.trim(),
      baseProductId: form.baseProductId ? Number(form.baseProductId) : null,
      employeeName: form.employeeName.trim() || null,
      laborCost: num(form.laborCost),
      salePrice: num(form.salePrice),
      status: form.status as RemanufactureStatus,
      notes: form.notes.trim() || null,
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
          <Field label="Nombre del producto remanufacturado" required class="sm:col-span-2">
            <Input value={form.name} onInput={set("name")} placeholder="Ej. Bomba hidráulica reparada" autofocus />
          </Field>

          <Field label="Producto base (opcional)" hint="Pieza original del inventario que se remanufactura">
            <Select value={form.baseProductId} onChange={set("baseProductId")}>
              <option value="">— Sin producto base —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>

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
                  <Select value={m.productId} onChange={(e) => onPickProduct(m.key, (e.target as HTMLSelectElement).value)}>
                    <option value="">— Material manual —</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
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
                  <Input
                    type="number"
                    min="0"
                    step="100"
                    class="text-right"
                    value={m.unitCost}
                    onInput={(e) => setRow(m.key, { unitCost: (e.target as HTMLInputElement).value })}
                    placeholder="0"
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
          <Field label="Mano de obra (COP)" hint="Valor del trabajo del empleado">
            <Input type="number" min="0" step="100" value={form.laborCost} onInput={set("laborCost")} placeholder="0" />
          </Field>

          <Field label="Precio de venta (COP)">
            <Input type="number" min="0" step="100" value={form.salePrice} onInput={set("salePrice")} placeholder="0" />
          </Field>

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
        </div>
      </form>
    </Modal>
  );
}
