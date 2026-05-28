import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Plus, Search, Package, AlertTriangle, Wallet, Pencil, Printer, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { Input, Select } from "@/shared/components/ui/Field";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact } from "@/shared/utils/format";
import { stockStatusLabel, stockStatusTone } from "@/shared/utils/stock";
import { listCategories } from "@/modules/categories/services/categoryService";
import { listBrands } from "@/modules/brands/services/brandService";
import { listSuppliers } from "@/modules/suppliers/services/supplierService";
import { listProducts, computeStats, deleteProduct } from "../services/productService";
import type { ProductView } from "../types";
import { ProductFormModal } from "../components/ProductFormModal";
import { PrintLabelModal } from "../components/PrintLabelModal";

export function ProductsPage() {
  const toast = useToast();
  const { query } = useLocation();

  const [search, setSearch] = useState<string>(query.q ?? "");
  const [categoryFilter, setCategoryFilter] = useState<string>("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductView | null>(null);
  const [printing, setPrinting] = useState<ProductView | null>(null);
  const [toDelete, setToDelete] = useState<ProductView | null>(null);

  useEffect(() => {
    if (query.q !== undefined) setSearch(query.q);
  }, [query.q]);

  const { data, loading, reload } = useAsync(async () => {
    const [products, categories, brands, suppliers] = await Promise.all([
      listProducts(),
      listCategories(),
      listBrands(),
      listSuppliers(),
    ]);
    return { products, categories, brands, suppliers };
  }, []);

  const stats = useMemo(() => (data ? computeStats(data.products) : null), [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.products.filter((p) => {
      const matchesCat = !categoryFilter || p.categoryId === Number(categoryFilter);
      if (!matchesCat) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        (p.internalCode ?? "").toLowerCase().includes(term) ||
        (p.manualCode ?? "").toLowerCase().includes(term) ||
        (p.barcode ?? "").toLowerCase().includes(term)
      );
    });
  }, [data, search, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (p: ProductView) => {
    setEditing(p);
    setFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteProduct(toDelete.id);
      toast.success("Producto eliminado");
      await reload();
    } catch (err) {
      toast.error("No se pudo eliminar el producto");
      console.error(err);
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Inventario"
        subtitle="Gestión de productos y stock"
        action={
          <Button onClick={openCreate}>
            <Plus size={16} />
            Agregar Producto
          </Button>
        }
      />

      {loading || !data || !stats ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <StatCard label="Total Productos" value={stats.totalProducts} icon={Package} tone="blue" />
            <StatCard label="Bajo Stock" value={stats.lowStockCount} hint="Requieren reposición" icon={AlertTriangle} tone="amber" />
            <StatCard
              label="Valor Inventario"
              value={formatCurrencyCompact(stats.inventoryValue)}
              hint={formatCurrency(stats.inventoryValue)}
              icon={Wallet}
              tone="emerald"
            />
          </div>

          <Card class="p-4">
            <div class="flex flex-col gap-3 sm:flex-row">
              <div class="relative flex-1">
                <Search size={16} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <Input
                  class="pl-9"
                  placeholder="Buscar por nombre, código interno o código de barras..."
                  value={search}
                  onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                />
              </div>
              <Select class="sm:w-56" value={categoryFilter} onChange={(e) => setCategoryFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todas las categorías</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card>
            {filtered.length === 0 ? (
              <EmptyState
                icon={Package}
                title="Sin productos"
                description={search || categoryFilter ? "No hay productos que coincidan con el filtro." : "Aún no has registrado productos."}
                action={
                  <Button onClick={openCreate}>
                    <Plus size={16} />
                    Agregar Producto
                  </Button>
                }
              />
            ) : (
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                      <th class="px-6 py-3 font-medium">Producto</th>
                      <th class="px-6 py-3 font-medium">Categoría</th>
                      <th class="px-6 py-3 font-medium">Marca</th>
                      <th class="px-6 py-3 text-center font-medium">Stock</th>
                      <th class="px-6 py-3 text-right font-medium">Precio</th>
                      <th class="px-6 py-3 text-center font-medium">Estado</th>
                      <th class="px-6 py-3 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((p) => (
                      <tr key={p.id} class="border-b border-border-soft last:border-0 hover:bg-white/[0.02]">
                        <td class="px-6 py-3.5">
                          <div class="font-medium text-fg">{p.name}</div>
                          <div class="text-xs text-faint">
                            {p.internalCode ?? "—"}
                            {p.shelfLocation ? ` · Estante ${p.shelfLocation}` : ""}
                          </div>
                        </td>
                        <td class="px-6 py-3.5 text-muted">{p.categoryName ?? "—"}</td>
                        <td class="px-6 py-3.5 text-muted">{p.brandName ?? "—"}</td>
                        <td class="px-6 py-3.5 text-center tabular-nums text-fg">
                          {p.quantity} <span class="text-faint">/ {p.minStock}</span>
                        </td>
                        <td class="px-6 py-3.5 text-right tabular-nums text-fg">{formatCurrency(p.price)}</td>
                        <td class="px-6 py-3.5 text-center">
                          <Badge tone={stockStatusTone[p.status]}>{stockStatusLabel[p.status]}</Badge>
                        </td>
                        <td class="px-6 py-3.5">
                          <div class="flex items-center justify-end gap-1">
                            <IconAction label="Editar" onClick={() => openEdit(p)}>
                              <Pencil size={16} />
                            </IconAction>
                            <IconAction label="Imprimir etiqueta" onClick={() => setPrinting(p)}>
                              <Printer size={16} />
                            </IconAction>
                            <IconAction label="Eliminar" danger onClick={() => setToDelete(p)}>
                              <Trash2 size={16} />
                            </IconAction>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <ProductFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        product={editing}
        categories={data?.categories ?? []}
        brands={data?.brands ?? []}
        suppliers={data?.suppliers ?? []}
        onSaved={reload}
      />

      <PrintLabelModal open={printing != null} onClose={() => setPrinting(null)} product={printing} />

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar producto"
        message={`¿Seguro que deseas eliminar "${toDelete?.name}"? Esta acción también borra su historial de movimientos.`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

function IconAction({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ComponentChildren;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      class={
        "rounded-md p-1.5 text-muted transition-colors hover:bg-white/[0.06] " +
        (danger ? "hover:text-red-400" : "hover:text-fg")
      }
    >
      {children}
    </button>
  );
}
