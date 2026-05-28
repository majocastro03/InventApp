import { useEffect, useState } from "preact/hooks";
import { Plus, Truck, Pencil, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Field, Input } from "@/shared/components/ui/Field";
import { Badge } from "@/shared/components/ui/Badge";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import type { Supplier } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listSuppliers, createSupplier, updateSupplier, deleteSupplier } from "../services/supplierService";

interface SupplierForm {
  name: string;
  salesperson: string;
  address: string;
  phone: string;
}

const emptyForm = (): SupplierForm => ({ name: "", salesperson: "", address: "", phone: "" });

export function SuppliersPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const [suppliers, products] = await Promise.all([listSuppliers(), listProducts()]);
    const counts = new Map<number, number>();
    for (const p of products) if (p.supplierId != null) counts.set(p.supplierId, (counts.get(p.supplierId) ?? 0) + 1);
    return { suppliers, counts };
  }, []);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierForm>(emptyForm());
  const [toDelete, setToDelete] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(
        editing
          ? {
              name: editing.name,
              salesperson: editing.salesperson ?? "",
              address: editing.address ?? "",
              phone: editing.phone ?? "",
            }
          : emptyForm(),
      );
    }
  }, [open, editing]);

  const set = (key: keyof SupplierForm) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));

  const save = async (e: Event) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("El nombre es obligatorio");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        salesperson: form.salesperson.trim() || null,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
      };
      if (editing) {
        await updateSupplier(editing.id, payload);
        toast.success("Proveedor actualizado");
      } else {
        await createSupplier(payload);
        toast.success("Proveedor creado");
      }
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error("No se pudo guardar el proveedor");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (s: Supplier) => {
    const count = data?.counts.get(s.id) ?? 0;
    if (count > 0) return toast.error(`No se puede eliminar: ${count} producto(s) usan este proveedor`);
    setToDelete(s);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteSupplier(toDelete.id);
      toast.success("Proveedor eliminado");
      await reload();
    } catch (err) {
      toast.error("No se pudo eliminar");
      console.error(err);
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Proveedores"
        subtitle="Contactos y datos de tus proveedores"
        action={
          <Button onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus size={16} />
            Agregar Proveedor
          </Button>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <Card>
          {data.suppliers.length === 0 ? (
            <EmptyState icon={Truck} title="Sin proveedores" description="Registra tu primer proveedor." />
          ) : (
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                  <th class="px-6 py-3 font-medium">Proveedor</th>
                  <th class="px-6 py-3 font-medium">Teléfono</th>
                  <th class="px-6 py-3 font-medium">Dirección</th>
                  <th class="px-6 py-3 text-center font-medium">Productos</th>
                  <th class="px-6 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.suppliers.map((s) => (
                  <tr key={s.id} class="border-b border-border-soft last:border-0 hover:bg-white/[0.02]">
                    <td class="px-6 py-3.5">
                      <div class="font-medium text-fg">{s.name}</div>
                      {s.salesperson ? <div class="text-xs text-faint">Vendedor: {s.salesperson}</div> : null}
                    </td>
                    <td class="px-6 py-3.5 text-muted">{s.phone || "—"}</td>
                    <td class="px-6 py-3.5 text-muted">{s.address || "—"}</td>
                    <td class="px-6 py-3.5 text-center">
                      <Badge tone="neutral">{data.counts.get(s.id) ?? 0}</Badge>
                    </td>
                    <td class="px-6 py-3.5">
                      <div class="flex items-center justify-end gap-1">
                        <button title="Editar" onClick={() => { setEditing(s); setOpen(true); }} class="rounded-md p-1.5 text-muted hover:bg-white/[0.06] hover:text-fg">
                          <Pencil size={16} />
                        </button>
                        <button title="Eliminar" onClick={() => requestDelete(s)} class="rounded-md p-1.5 text-muted hover:bg-white/[0.06] hover:text-red-400">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar proveedor" : "Nuevo proveedor"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </>
        }
      >
        <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={save}>
          <Field label="Nombre" required class="sm:col-span-2">
            <Input value={form.name} onInput={set("name")} placeholder="Ej. Repuestos Andinos S.A.S" autofocus />
          </Field>
          <Field label="Vendedor">
            <Input value={form.salesperson} onInput={set("salesperson")} placeholder="Nombre del contacto" />
          </Field>
          <Field label="Teléfono">
            <Input value={form.phone} onInput={set("phone")} placeholder="Ej. 601 4567890" />
          </Field>
          <Field label="Dirección" class="sm:col-span-2">
            <Input value={form.address} onInput={set("address")} placeholder="Ciudad y dirección" />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar proveedor"
        message={`¿Eliminar el proveedor "${toDelete?.name}"?`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
