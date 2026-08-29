import { useEffect, useMemo, useState } from "preact/hooks";
import { Check, PackageSearch, Plus, SlidersHorizontal, X } from "lucide-preact";
import { Input, Select } from "@/shared/components/ui/Field";
import { SearchableSelect } from "@/shared/components/ui/SearchableSelect";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { SearchInput } from "@/shared/components/Filters";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { stockStatusLabel, type StockStatus } from "@/shared/utils/stock";
import { matchesTerms, searchTerms } from "@/shared/utils/search";
import type { ProductView } from "@/modules/products/types";

/** Valor especial del filtro de estante para los productos sin ubicación asignada. */
const NO_SHELF = "__sin_estante__";

/** Código visible del producto (el mismo criterio que usa la etiqueta impresa). */
export const codeOf = (p: ProductView): string =>
  p.internalCode || p.manualCode || `INV-${String(p.id).padStart(5, "0")}`;

/** Busca en los mismos campos y con el mismo criterio que el buscador de Inventario. */
const matches = (p: ProductView, terms: string[]): boolean =>
  matchesTerms(terms, p.name, p.description, p.internalCode, p.manualCode, p.barcode, p.shelfLocation);

/** Color del stock según su estado, igual que el badge de Inventario. */
const stockTone: Record<StockStatus, string> = {
  normal: "text-fg",
  low: "text-amber-400",
  critical: "text-red-400",
};

interface ProductCatalogProps {
  products: ProductView[];
  /** Ids ya agregados al panel de la derecha: se marcan con ✓. */
  selectedIds: number[];
  onPick: (product: ProductView) => void;
  /**
   * Los productos sin stock se ven en gris y no se pueden agregar.
   * Solo aplica a la venta; en entradas y ajustes hay que poder tocar un producto en cero.
   */
  requireStock?: boolean;
  /** Estado inicial del botón "Solo con stock". */
  defaultOnlyInStock?: boolean;
  /** Al cambiar de valor se limpian los filtros (se le pasa el `open` del modal). */
  resetKey?: unknown;
  /** Texto del botón de agregar, para el `title` de cada fila. */
  addLabel?: string;
}

/**
 * Catálogo de productos con buscador, filtros avanzados y tabla paginada.
 * Es el mismo panel que usan la venta, la entrada y el ajuste.
 */
export function ProductCatalog({
  products,
  selectedIds,
  onPick,
  requireStock = false,
  defaultOnlyInStock = false,
  resetKey,
  addLabel = "Agregar",
}: ProductCatalogProps) {
  const [search, setSearch] = useState("");
  const [onlyInStock, setOnlyInStock] = useState(defaultOnlyInStock);
  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [shelfFilter, setShelfFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const clearFilters = () => {
    setSearch("");
    setOnlyInStock(defaultOnlyInStock);
    setCategoryFilter("");
    setBrandFilter("");
    setShelfFilter("");
    setStatusFilter("");
    setMinPrice("");
    setMaxPrice("");
  };

  useEffect(() => {
    clearFilters();
    setShowFilters(false);
  }, [resetKey]);

  // Opciones de los filtros, tomadas de los mismos productos.
  const options = useMemo(() => {
    const categories = new Map<number, string>();
    const brands = new Map<number, string>();
    const shelves = new Map<string, string>();
    let hasNoShelf = false;
    for (const p of products) {
      if (p.categoryId && p.categoryName) categories.set(p.categoryId, p.categoryName);
      if (p.brandId && p.brandName) brands.set(p.brandId, p.brandName);
      const shelf = (p.shelfLocation ?? "").trim();
      if (shelf) shelves.set(shelf.toLowerCase(), shelf);
      else hasNoShelf = true;
    }
    const named = (m: Map<number, string>) =>
      [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es"));
    return {
      categories: named(categories),
      brands: named(brands),
      shelves: [...shelves.values()].sort((a, b) => a.localeCompare(b, "es", { numeric: true })),
      hasNoShelf,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const terms = searchTerms(search);
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    return products.filter((p) => {
      if (onlyInStock && p.quantity <= 0) return false;
      if (categoryFilter && p.categoryId !== Number(categoryFilter)) return false;
      if (brandFilter && p.brandId !== Number(brandFilter)) return false;
      if (shelfFilter) {
        const shelf = (p.shelfLocation ?? "").trim();
        if (shelfFilter === NO_SHELF ? !!shelf : shelf.toLowerCase() !== shelfFilter.toLowerCase()) return false;
      }
      if (statusFilter && p.status !== statusFilter) return false;
      if (min != null && p.finalPrice < min) return false;
      if (max != null && p.finalPrice > max) return false;
      if (!matches(p, terms)) return false;
      return true;
    });
  }, [products, search, onlyInStock, categoryFilter, brandFilter, shelfFilter, statusFilter, minPrice, maxPrice]);

  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered);

  const advancedCount = [categoryFilter, brandFilter, shelfFilter, statusFilter, minPrice, maxPrice].filter(
    Boolean,
  ).length;
  const filtersActive = !!search || onlyInStock !== defaultOnlyInStock || advancedCount > 0;

  return (
    <section class="flex min-h-0 flex-col gap-3">
      <div class="shrink-0 rounded-xl border border-border bg-panel-2 p-3">
        <div class="flex flex-col gap-2.5">
          <SearchInput
            placeholder="Buscar por nombre, descripción, código o estante..."
            value={search}
            onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
          />

          <div class="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOnlyInStock((v) => !v)}
              class={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                onlyInStock
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-border bg-panel text-muted hover:text-fg",
              )}
            >
              <Check size={13} class={onlyInStock ? "" : "opacity-30"} />
              Solo con stock
            </button>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-fg"
            >
              <SlidersHorizontal size={13} />
              {showFilters ? "Menos filtros" : "Más filtros"}
              {advancedCount > 0 ? (
                <span class="rounded-full bg-accent/20 px-1.5 text-[10px] text-accent">{advancedCount}</span>
              ) : null}
            </button>
          </div>

          {showFilters ? (
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <SearchableSelect
                options={options.categories.map((c) => ({ id: String(c.id), label: c.name }))}
                value={categoryFilter || null}
                onChange={(id) => setCategoryFilter(id == null ? "" : String(id))}
                clearLabel="Todas las categorías"
                searchPlaceholder="Buscar categoría..."
              />
              <SearchableSelect
                options={options.brands.map((b) => ({ id: String(b.id), label: b.name }))}
                value={brandFilter || null}
                onChange={(id) => setBrandFilter(id == null ? "" : String(id))}
                clearLabel="Todas las marcas"
                searchPlaceholder="Buscar marca..."
              />
              <SearchableSelect
                options={[
                  ...options.shelves.map((s) => ({ id: s, label: `Estante ${s}` })),
                  ...(options.hasNoShelf ? [{ id: NO_SHELF, label: "Sin estante asignado" }] : []),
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
          ) : null}

          <div class="flex items-center justify-between text-[11px] text-faint">
            <span>
              Mostrando {filtered.length} de {products.length}
            </span>
            {filtersActive ? (
              <button
                type="button"
                onClick={clearFilters}
                class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-muted transition-colors hover:bg-subtle hover:text-fg"
              >
                <X size={12} />
                Limpiar filtros
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-panel-2">
        {filtered.length === 0 ? (
          <div class="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center">
            <PackageSearch size={22} class="text-faint" />
            <p class="text-sm text-muted">Sin productos</p>
            <p class="text-xs text-faint">No hay productos que coincidan con el filtro.</p>
          </div>
        ) : (
          <>
            <PageSizeBar
              pageSize={pageSize}
              onPageSize={setPageSize}
              total={filtered.length}
              label="productos"
              dense
              class="shrink-0"
            />
            <div class="min-h-0 flex-1 overflow-y-auto">
              <table class="w-full table-fixed text-sm">
                <thead class="sticky top-0 z-10 bg-panel-2">
                  <tr class="border-b border-border text-left text-[11px] uppercase tracking-wide text-faint">
                    <th class="w-28 px-3 py-2 font-medium">Código</th>
                    <th class="px-3 py-2 font-medium">Producto</th>
                    <th class="w-20 px-2 py-2 text-center font-medium">Stock</th>
                    <th class="w-28 px-2 py-2 text-right font-medium">Precio</th>
                    <th class="w-10 px-2 py-2">
                      <span class="sr-only">Agregar</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {slice.map((p) => {
                    const u = unitShort[toUnit(p.unit)];
                    const picked = selectedIds.includes(p.id);
                    const blocked = requireStock && p.quantity <= 0;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          if (!blocked) onPick(p);
                        }}
                        class={cn(
                          "border-b border-border-soft last:border-0",
                          blocked ? "opacity-50" : "cursor-pointer hover:bg-hover",
                        )}
                      >
                        {/* El código tiene columna propia: es por donde buscan en el taller. */}
                        <td class="px-3 py-2">
                          <div class="truncate font-semibold tabular-nums text-fg" title={codeOf(p)}>
                            {codeOf(p)}
                          </div>
                          {p.shelfLocation ? (
                            <div class="truncate text-[11px] text-faint">Est. {p.shelfLocation}</div>
                          ) : null}
                        </td>
                        <td class="px-3 py-2">
                          <div class="truncate text-[13px] font-medium text-fg" title={p.name}>
                            {p.name}
                          </div>
                          {p.description ? (
                            <div class="truncate text-[11px] text-faint" title={p.description}>
                              {p.description}
                            </div>
                          ) : null}
                        </td>
                        <td class={cn("px-2 py-2 text-center text-xs tabular-nums", stockTone[p.status])}>
                          {formatNumber(p.quantity)} {u}
                        </td>
                        <td class="px-2 py-2 text-right tabular-nums text-fg">
                          {formatCurrency(p.finalPrice)}
                          {p.discountAmount > 0 ? (
                            <div class="text-[11px] text-faint line-through">{formatCurrency(p.price)}</div>
                          ) : null}
                        </td>
                        <td class="px-2 py-2 text-right">
                          <button
                            type="button"
                            disabled={blocked}
                            title={blocked ? "Sin stock" : addLabel}
                            aria-label={blocked ? "Sin stock" : addLabel}
                            onClick={(e) => {
                              e.stopPropagation();
                              onPick(p);
                            }}
                            class={cn(
                              "inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed",
                              picked
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-border text-muted hover:bg-hover hover:text-fg",
                            )}
                          >
                            {picked ? <Check size={14} /> : <Plus size={14} />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pageSize === "all" ? null : (
              <div class="shrink-0 border-t border-border px-3 py-2">
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  total={filtered.length}
                  pageSize={pageSize}
                  onPage={setPage}
                  label="productos"
                  compact
                />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
