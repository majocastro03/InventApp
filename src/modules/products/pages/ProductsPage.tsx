import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Plus, Package, AlertTriangle, Wallet, Pencil, Printer, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact } from "@/shared/utils/format";
import { stockStatusLabel, stockStatusTone, type StockStatus } from "@/shared/utils/stock";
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
  const [brandFilter, setBrandFilter] = useState<string>("");
  const [supplierFilter, setSupplierFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");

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
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    return data.products.filter((p) => {
      if (categoryFilter && p.categoryId !== Number(categoryFilter)) return false;
      if (brandFilter && p.brandId !== Number(brandFilter)) return false;
      if (supplierFilter && p.supplierId !== Number(supplierFilter)) return false;
      if (statusFilter && p.status !== statusFilter) return false;
      if (min != null && p.price < min) return false;
      if (max != null && p.price > max) return false;
      if (term) {
        const matchesTerm =
          p.name.toLowerCase().includes(term) ||
          (p.internalCode ?? "").toLowerCase().includes(term) ||
          (p.manualCode ?? "").toLowerCase().includes(term) ||
          (p.barcode ?? "").toLowerCase().includes(term) ||
          (p.shelfLocation ?? "").toLowerCase().includes(term);
        if (!matchesTerm) return false;
      }
      return true;
    });
  }, [data, search, categoryFilter, brandFilter, supplierFilter, statusFilter, minPrice, maxPrice]);

  const filtersActive =
    !!search || !!categoryFilter || !!brandFilter || !!supplierFilter || !!statusFilter || !!minPrice || !!maxPrice;

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setBrandFilter("");
    setSupplierFilter("");
    setStatusFilter("");
    setMinPrice("");
    setMaxPrice("");
  };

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

          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.products.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <SearchInput
                class="sm:col-span-2 lg:col-span-3"
                placeholder="Buscar por nombre, código interno, código de barras o estante..."
                value={search}
                onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
              />
              <Select value={categoryFilter} onChange={(e) => setCategoryFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todas las categorías</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select value={brandFilter} onChange={(e) => setBrandFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todas las marcas</option>
                {data.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <Select value={supplierFilter} onChange={(e) => setSupplierFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todos los proveedores</option>
                {data.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Select value={statusFilter} onChange={(e) => setStatusFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Cualquier estado</option>
                {(Object.keys(stockStatusLabel) as StockStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {stockStatusLabel[s]}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                min="0"
                step="1000"
                placeholder="Precio mínimo"
                value={minPrice}
                onInput={(e) => setMinPrice((e.target as HTMLInputElement).value)}
              />
              <Input
                type="number"
                min="0"
                step="1000"
                placeholder="Precio máximo"
                value={maxPrice}
                onInput={(e) => setMaxPrice((e.target as HTMLInputElement).value)}
              />
            </div>
          </FilterBar>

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
                      <tr key={p.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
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
        "rounded-md p-1.5 text-muted transition-colors hover:bg-subtle " +
        (danger ? "hover:text-red-400" : "hover:text-fg")
      }
    >
      {children}
    </button>
  );
}
