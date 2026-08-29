import { useEffect, useMemo, useState } from "preact/hooks";
import { Plus, Tag, Pencil, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { AlphabetFilter, initialOf } from "@/shared/components/AlphabetFilter";
import { Badge } from "@/shared/components/ui/Badge";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import type { Brand } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { ImportButton } from "@/modules/imports/components/ImportButton";
import { brandsImporter } from "@/modules/imports/importers";
import { listBrands, createBrand, updateBrand, deleteBrand } from "../services/brandService";

export function BrandsPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const [brands, products] = await Promise.all([listBrands(), listProducts()]);
    const counts = new Map<number, number>();
    for (const p of products) if (p.brandId != null) counts.set(p.brandId, (counts.get(p.brandId) ?? 0) + 1);
    return { brands, counts };
  }, []);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [name, setName] = useState("");
  const [toDelete, setToDelete] = useState<Brand | null>(null);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState("");
  const [usageFilter, setUsageFilter] = useState("");

  const initials = useMemo(
    () => new Set((data?.brands ?? []).map((b) => initialOf(b.name))),
    [data],
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.brands.filter((b) => {
      if (letter && initialOf(b.name) !== letter) return false;
      const count = data.counts.get(b.id) ?? 0;
      if (usageFilter === "with" && count === 0) return false;
      if (usageFilter === "without" && count > 0) return false;
      if (term) return b.name.toLowerCase().includes(term);
      return true;
    });
  }, [data, search, letter, usageFilter]);

  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered);

  const filtersActive = !!search || !!letter || !!usageFilter;
  const clearFilters = () => {
    setSearch("");
    setLetter("");
    setUsageFilter("");
  };

  useEffect(() => {
    if (open) setName(editing?.name ?? "");
  }, [open, editing]);

  const save = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("El nombre es obligatorio");
    setSaving(true);
    try {
      if (editing) {
        await updateBrand(editing.id, { name: name.trim() });
        toast.success("Marca actualizada");
      } else {
        await createBrand({ name: name.trim() });
        toast.success("Marca creada");
      }
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error("No se pudo guardar la marca");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (b: Brand) => {
    const count = data?.counts.get(b.id) ?? 0;
    if (count > 0) return toast.error(`No se puede eliminar: ${count} producto(s) usan esta marca`);
    setToDelete(b);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteBrand(toDelete.id);
      toast.success("Marca eliminada");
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
        title="Marcas"
        subtitle="Fabricantes y marcas de los repuestos"
        action={
          <div class="flex items-center gap-2">
            <ImportButton importer={brandsImporter} onImported={reload} />
            <Button onClick={() => { setEditing(null); setOpen(true); }}>
              <Plus size={16} />
              Agregar Marca
            </Button>
          </div>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.brands.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SearchInput
                placeholder="Buscar por nombre..."
                value={search}
                onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
              />
              <Select value={usageFilter} onChange={(e) => setUsageFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todas</option>
                <option value="with">Con productos</option>
                <option value="without">Sin productos</option>
              </Select>
            </div>
            <AlphabetFilter value={letter} onChange={setLetter} available={initials} />
          </FilterBar>

          <Card>
            <PageSizeBar
              pageSize={pageSize}
              onPageSize={setPageSize}
              total={filtered.length}
              label="marcas"
            />
            {filtered.length === 0 ? (
              <EmptyState
                icon={Tag}
                title="Sin marcas"
                description={filtersActive ? "No hay marcas que coincidan con el filtro." : "Crea la primera marca."}
              />
            ) : (
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                    <th class="px-6 py-3 font-medium">Nombre</th>
                    <th class="px-6 py-3 text-center font-medium">Productos</th>
                    <th class="px-6 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {slice.map((b) => (
                  <tr key={b.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                    <td class="px-6 py-3.5 font-medium text-fg">{b.name}</td>
                    <td class="px-6 py-3.5 text-center">
                      <Badge tone="neutral">{data.counts.get(b.id) ?? 0}</Badge>
                    </td>
                    <td class="px-6 py-3.5">
                      <div class="flex items-center justify-end gap-1">
                        <button title="Editar" onClick={() => { setEditing(b); setOpen(true); }} class="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-fg">
                          <Pencil size={16} />
                        </button>
                        <button title="Eliminar" onClick={() => requestDelete(b)} class="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-red-400">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            )}
            {filtered.length > 0 && pageSize !== "all" ? (
              <div class="border-t border-border px-6 py-3">
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  total={filtered.length}
                  pageSize={pageSize}
                  onPage={setPage}
                  label="marcas"
                />
              </div>
            ) : null}
          </Card>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar marca" : "Nueva marca"}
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
        <form onSubmit={save}>
          <Field label="Nombre" required>
            <Input value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="Ej. Caterpillar" autofocus />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar marca"
        message={`¿Eliminar la marca "${toDelete?.name}"?`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
