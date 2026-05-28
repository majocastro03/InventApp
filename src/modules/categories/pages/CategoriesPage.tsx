import { useEffect, useState } from "preact/hooks";
import { Plus, Tags, Pencil, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Field, Input, Textarea } from "@/shared/components/ui/Field";
import { Badge } from "@/shared/components/ui/Badge";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import type { Category } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listCategories, createCategory, updateCategory, deleteCategory } from "../services/categoryService";

export function CategoriesPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const [categories, products] = await Promise.all([listCategories(), listProducts()]);
    const counts = new Map<number, number>();
    for (const p of products) if (p.categoryId != null) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    return { categories, counts };
  }, []);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editing?.name ?? "");
      setDescription(editing?.description ?? "");
    }
  }, [open, editing]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };
  const openEdit = (c: Category) => {
    setEditing(c);
    setOpen(true);
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("El nombre es obligatorio");
    setSaving(true);
    try {
      const payload = { name: name.trim(), description: description.trim() || null };
      if (editing) {
        await updateCategory(editing.id, payload);
        toast.success("Categoría actualizada");
      } else {
        await createCategory(payload);
        toast.success("Categoría creada");
      }
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error("No se pudo guardar la categoría");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (c: Category) => {
    const count = data?.counts.get(c.id) ?? 0;
    if (count > 0) return toast.error(`No se puede eliminar: ${count} producto(s) usan esta categoría`);
    setToDelete(c);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteCategory(toDelete.id);
      toast.success("Categoría eliminada");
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
        title="Categorías"
        subtitle="Organiza los productos por tipo"
        action={
          <Button onClick={openCreate}>
            <Plus size={16} />
            Agregar Categoría
          </Button>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <Card>
          {data.categories.length === 0 ? (
            <EmptyState icon={Tags} title="Sin categorías" description="Crea la primera categoría para clasificar tus productos." />
          ) : (
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                  <th class="px-6 py-3 font-medium">Nombre</th>
                  <th class="px-6 py-3 font-medium">Descripción</th>
                  <th class="px-6 py-3 text-center font-medium">Productos</th>
                  <th class="px-6 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {data.categories.map((c) => (
                  <tr key={c.id} class="border-b border-border-soft last:border-0 hover:bg-white/[0.02]">
                    <td class="px-6 py-3.5 font-medium text-fg">{c.name}</td>
                    <td class="px-6 py-3.5 text-muted">{c.description || "—"}</td>
                    <td class="px-6 py-3.5 text-center">
                      <Badge tone="neutral">{data.counts.get(c.id) ?? 0}</Badge>
                    </td>
                    <td class="px-6 py-3.5">
                      <div class="flex items-center justify-end gap-1">
                        <button title="Editar" onClick={() => openEdit(c)} class="rounded-md p-1.5 text-muted hover:bg-white/[0.06] hover:text-fg">
                          <Pencil size={16} />
                        </button>
                        <button title="Eliminar" onClick={() => requestDelete(c)} class="rounded-md p-1.5 text-muted hover:bg-white/[0.06] hover:text-red-400">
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
        title={editing ? "Editar categoría" : "Nueva categoría"}
        size="sm"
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
        <form class="flex flex-col gap-4" onSubmit={save}>
          <Field label="Nombre" required>
            <Input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Ej. Filtros" autofocus />
          </Field>
          <Field label="Descripción">
            <Textarea value={description} onInput={(e) => setDescription((e.target as HTMLTextAreaElement).value)} placeholder="Opcional" />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar categoría"
        message={`¿Eliminar la categoría "${toDelete?.name}"?`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
