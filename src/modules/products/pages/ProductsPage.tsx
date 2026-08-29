import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Plus, Package, Cpu, AlertTriangle, Wallet, Eye, Pencil, Printer, Trash2, type LucideIcon } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { Input, Select } from "@/shared/components/ui/Field";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { AlphabetFilter, initialOf } from "@/shared/components/AlphabetFilter";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { stockStatusLabel, stockStatusTone, type StockStatus } from "@/shared/utils/stock";
import { matchesTerms, searchTerms } from "@/shared/utils/search";
import type { InventoryKind } from "@/shared/db/schema";
import { listCategories } from "@/modules/categories/services/categoryService";
import { listBrands } from "@/modules/brands/services/brandService";
import { listSuppliers } from "@/modules/suppliers/services/supplierService";
import { ImportButton } from "@/modules/imports/components/ImportButton";
import { productsImporter } from "@/modules/imports/importers";
import { listProducts, computeStats, deleteProduct } from "../services/productService";
import type { ProductView } from "../types";
import { ProductFormModal } from "../components/ProductFormModal";
import { ProductDetailModal } from "../components/ProductDetailModal";
import { PrintLabelModal } from "../components/PrintLabelModal";

/** Valor especial del filtro de estante para los productos sin ubicación asignada. */
const NO_SHELF = "__sin_estante__";

interface ScreenConfig {
  title: string;
  subtitle: string;
  addLabel: string;
  emptyDescription: string;
  icon: LucideIcon;
  showImport: boolean;
}

const CONFIG: Record<InventoryKind, ScreenConfig> = {
  general: {
    title: "Inventario",
    subtitle: "Gestión de productos y stock",
    addLabel: "Agregar Producto",
    emptyDescription: "Aún no has registrado productos.",
    icon: Package,
    showImport: true,
  },
  electronica: {
    title: "Electrónica",
    subtitle: "Inventario independiente de productos de electrónica",
    addLabel: "Agregar Producto",
    emptyDescription: "Aún no has registrado productos de electrónica.",
    icon: Cpu,
    showImport: false,
  },
};

interface ProductsScreenProps {
  inventory: InventoryKind;
}

export function ProductsScreen({ inventory }: ProductsScreenProps) {
  const cfg = CONFIG[inventory];
  const toast = useToast();
  const { query } = useLocation();

  const [search, setSearch] = useState<string>(query.q ?? "");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [brandFilter, setBrandFilter] = useState<string>("");
  const [supplierFilter, setSupplierFilter] = useState<string>("");
  const [shelfFilter, setShelfFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>(query.estado ?? "");
  const [letterFilter, setLetterFilter] = useState<string>("");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductView | null>(null);
  const [viewing, setViewing] = useState<ProductView | null>(null);
  const [printing, setPrinting] = useState<ProductView | null>(null);
  const [toDelete, setToDelete] = useState<ProductView | null>(null);

  useEffect(() => {
    if (query.q !== undefined) setSearch(query.q);
  }, [query.q]);

  useEffect(() => {
    if (query.estado !== undefined) setStatusFilter(query.estado);
  }, [query.estado]);

  const { data, loading, reload } = useAsync(async () => {
    const [products, categories, brands, suppliers] = await Promise.all([
      listProducts(inventory),
      listCategories(),
      listBrands(),
      listSuppliers(),
    ]);
    return { products, categories, brands, suppliers };
  }, [inventory]);

  const stats = useMemo(() => (data ? computeStats(data.products) : null), [data]);

  const initials = useMemo(
    () => new Set((data?.products ?? []).map((p) => initialOf(p.name))),
    [data],
  );

  // Estantes existentes (sin repetir, ignorando mayúsculas) para alimentar el filtro.
  const shelves = useMemo(() => {
    const byKey = new Map<string, string>();
    let hasNone = false;
    for (const p of data?.products ?? []) {
      const shelf = (p.shelfLocation ?? "").trim();
      if (!shelf) hasNone = true;
      else if (!byKey.has(shelf.toLowerCase())) byKey.set(shelf.toLowerCase(), shelf);
    }
    const list = [...byKey.values()].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    return { list, hasNone };
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const terms = searchTerms(search);
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    return data.products.filter((p) => {
      if (categoryFilter && p.categoryId !== Number(categoryFilter)) return false;
      if (brandFilter && p.brandId !== Number(brandFilter)) return false;
      if (supplierFilter && p.supplierId !== Number(supplierFilter)) return false;
      if (shelfFilter) {
        const shelf = (p.shelfLocation ?? "").trim();
        if (shelfFilter === NO_SHELF ? !!shelf : shelf.toLowerCase() !== shelfFilter.toLowerCase()) return false;
      }
      if (statusFilter && p.status !== statusFilter) return false;
      if (letterFilter && initialOf(p.name) !== letterFilter) return false;
      if (min != null && p.finalPrice < min) return false;
      if (max != null && p.finalPrice > max) return false;
      // Nombre y descripción van juntos: el término puede repartirse entre los dos.
      if (!matchesTerms(terms, p.name, p.description, p.internalCode, p.manualCode, p.barcode, p.shelfLocation)) {
        return false;
      }
      return true;
    });
  }, [data, search, categoryFilter, brandFilter, supplierFilter, shelfFilter, statusFilter, letterFilter, minPrice, maxPrice]);

  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered);

  const filtersActive =
    !!search ||
    !!categoryFilter ||
    !!brandFilter ||
    !!supplierFilter ||
    !!shelfFilter ||
    !!statusFilter ||
    !!letterFilter ||
    !!minPrice ||
    !!maxPrice;

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setBrandFilter("");
    setSupplierFilter("");
    setShelfFilter("");
    setStatusFilter("");
    setLetterFilter("");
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
        title={cfg.title}
        subtitle={cfg.subtitle}
        action={
          <div class="flex items-center gap-2">
            {cfg.showImport ? <ImportButton importer={productsImporter} onImported={reload} /> : null}
            <Button onClick={openCreate}>
              <Plus size={16} />
              {cfg.addLabel}
            </Button>
          </div>
        }
      />

      {loading || !data || !stats ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <StatCard label="Total Productos" value={stats.totalProducts} icon={cfg.icon} tone="blue" />
            <StatCard
              label="Bajo Stock"
              value={stats.lowStockCount + stats.criticalCount}
              hint="Requieren reposición"
              icon={AlertTriangle}
              tone="amber"
            />
            <StatCard
              label="Valor Inventario"
              value={formatCurrencyCompact(stats.inventoryValue)}
              hint={formatCurrency(stats.inventoryValue)}
              icon={Wallet}
              tone="emerald"
            />
          </div>

          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.products.length}>
            <div class="flex flex-col gap-3">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <SearchInput
                  class="sm:col-span-2 lg:col-span-3"
                  placeholder="Buscar por nombre, descripción, código o estante..."
                  value={search}
                  onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                />
                <SearchableSelect
                  options={data.categories.map((c) => ({ id: String(c.id), label: c.name }))}
                  value={categoryFilter || null}
                  onChange={(id) => setCategoryFilter(id == null ? "" : String(id))}
                  clearLabel="Todas las categorías"
                  searchPlaceholder="Buscar categoría..."
                />
                <SearchableSelect
                  options={data.brands.map((b) => ({ id: String(b.id), label: b.name }))}
                  value={brandFilter || null}
                  onChange={(id) => setBrandFilter(id == null ? "" : String(id))}
                  clearLabel="Todas las marcas"
                  searchPlaceholder="Buscar marca..."
                />
                <SearchableSelect
                  options={data.suppliers.map((s) => ({ id: String(s.id), label: s.name }))}
                  value={supplierFilter || null}
                  onChange={(id) => setSupplierFilter(id == null ? "" : String(id))}
                  clearLabel="Todos los proveedores"
                  searchPlaceholder="Buscar proveedor..."
                />
                <SearchableSelect
                  options={[
                    ...shelves.list.map((s) => ({ id: s, label: `Estante ${s}` })),
                    ...(shelves.hasNone ? [{ id: NO_SHELF, label: "Sin estante asignado" }] : []),
                  ]}
                  value={shelfFilter || null}
                  onChange={(id) => setShelfFilter(id == null ? "" : String(id))}
                  clearLabel="Todos los estantes"
                  searchPlaceholder="Buscar estante..."
                />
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

              <AlphabetFilter value={letterFilter} onChange={setLetterFilter} available={initials} />
            </div>
          </FilterBar>

          <Card>
            <PageSizeBar
              pageSize={pageSize}
              onPageSize={setPageSize}
              total={filtered.length}
              label="productos"
            />
            {filtered.length === 0 ? (
              <EmptyState
                icon={cfg.icon}
                title="Sin productos"
                description={filtersActive ? "No hay productos que coincidan con el filtro." : cfg.emptyDescription}
                action={
                  <Button onClick={openCreate}>
                    <Plus size={16} />
                    {cfg.addLabel}
                  </Button>
                }
              />
            ) : (
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                      <th class="px-6 py-3 font-medium">Producto</th>
                      <th class="px-6 py-3 font-medium">Descripción</th>
                      <th class="px-6 py-3 font-medium">Categoría</th>
                      <th class="px-6 py-3 font-medium">Marca</th>
                      <th class="px-6 py-3 text-center font-medium">Estante</th>
                      <th class="px-6 py-3 text-center font-medium">Stock</th>
                      <th class="px-6 py-3 text-right font-medium">Precio</th>
                      <th class="px-6 py-3 text-center font-medium">Estado</th>
                      <th class="w-px whitespace-nowrap px-6 py-3 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((p) => {
                      const u = toUnit(p.unit);
                      return (
                        <tr key={p.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                          <td class="px-6 py-3.5">
                            <div class="flex items-center gap-3">
                              {p.image ? (
                                <img
                                  src={p.image}
                                  alt={p.name}
                                  class="h-10 w-10 shrink-0 rounded-md border border-border-soft object-cover"
                                />
                              ) : null}
                              <div class="min-w-0">
                                <div class="max-w-[16rem] truncate font-medium text-fg" title={p.name}>
                                  {p.name}
                                </div>
                                <div class="text-xs text-faint">{p.internalCode ?? "—"}</div>
                              </div>
                            </div>
                          </td>
                          <td class="px-6 py-3.5 text-muted">
                            {p.description ? (
                              <div class="max-w-[16rem] truncate" title={p.description}>
                                {p.description}
                              </div>
                            ) : (
                              <span class="text-faint">—</span>
                            )}
                          </td>
                          <td class="px-6 py-3.5 text-muted">
                            <div class="max-w-[10rem] truncate" title={p.categoryName ?? undefined}>
                              {p.categoryName ?? "—"}
                            </div>
                          </td>
                          <td class="px-6 py-3.5 text-muted">
                            <div class="max-w-[10rem] truncate" title={p.brandName ?? undefined}>
                              {p.brandName ?? "—"}
                            </div>
                          </td>
                          <td class="px-6 py-3.5 text-center">
                            {p.shelfLocation ? (
                              <Badge tone="neutral">{p.shelfLocation}</Badge>
                            ) : (
                              <span class="text-faint">—</span>
                            )}
                          </td>
                          <td class="px-6 py-3.5 text-center tabular-nums text-fg">
                            {formatNumber(p.quantity)} {unitShort[u]}{" "}
                            <span class="text-faint">/ {formatNumber(p.minStock)}</span>
                          </td>
                          <td class="px-6 py-3.5 text-right tabular-nums text-fg">
                            {formatCurrency(p.finalPrice)}
                            {p.discountAmount > 0 ? (
                              <div class="text-xs text-faint">
                                <span class="line-through">{formatCurrency(p.price)}</span>{" "}
                                <span class="text-emerald-400">
                                  {p.discountType === "percent"
                                    ? `-${formatNumber(p.discountPercent)}%`
                                    : `- ${formatCurrency(p.discountFixed)}`}
                                </span>
                              </div>
                            ) : null}
                          </td>
                          <td class="px-6 py-3.5 text-center">
                            <Badge tone={stockStatusTone[p.status]}>{stockStatusLabel[p.status]}</Badge>
                          </td>
                          <td class="w-px whitespace-nowrap px-6 py-3.5">
                            <div class="flex items-center justify-end gap-1">
                              <IconAction label="Ver detalle" onClick={() => setViewing(p)}>
                                <Eye size={16} />
                              </IconAction>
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {filtered.length > 0 && pageSize !== "all" ? (
              <div class="border-t border-border px-6 py-3">
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  total={filtered.length}
                  pageSize={pageSize}
                  onPage={setPage}
                  label="productos"
                />
              </div>
            ) : null}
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
        inventory={inventory}
        onSaved={reload}
      />

      <ProductDetailModal
        open={viewing != null}
        onClose={() => setViewing(null)}
        product={viewing}
        onEdit={(p) => {
          setViewing(null);
          openEdit(p);
        }}
        onPrint={(p) => {
          setViewing(null);
          setPrinting(p);
        }}
      />

      <PrintLabelModal open={printing != null} onClose={() => setPrinting(null)} product={printing} />

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar producto"
        message={`¿Seguro que deseas eliminar "${[toDelete?.name, toDelete?.description?.trim()].filter(Boolean).join(" · ")}"? Esta acción también borra su historial de movimientos.`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

export function ProductsPage() {
  return <ProductsScreen inventory="general" />;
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
