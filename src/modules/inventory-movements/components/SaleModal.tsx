import { useEffect, useMemo, useState } from "preact/hooks";
import { Check, Minus, PackageSearch, Plus, ShoppingCart, SlidersHorizontal, Trash2, X } from "lucide-preact";
import { Modal } from "@/shared/components/ui/Modal";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/shared/components/ui/Field";
import { CurrencyInput } from "@/shared/components/ui/CurrencyInput";
import { Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { SearchInput } from "@/shared/components/Filters";
import { useToast } from "@/shared/components/ui/Toast";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatNumber } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { discountAmountFor, type DiscountType } from "@/shared/utils/discount";
import { stockStatusLabel, type StockStatus } from "@/shared/utils/stock";
import { productDiscount, type ProductView } from "@/modules/products/types";
import { createSale, saleInfoFor } from "../services/movementService";
import type { MovementDiscountMode, ReceiptItem } from "../types";
import { SaleReceiptModal } from "./SaleReceiptModal";

/** Productos por página en la tabla del catálogo. */
const PAGE_SIZE = 7;

/** Valor especial del filtro de estante para los productos sin ubicación asignada. */
const NO_SHELF = "__sin_estante__";

interface CartLine {
  product: ProductView;
  /** Cantidad como texto, para no pelear con el input mientras se escribe. */
  qty: string;
  discountMode: MovementDiscountMode;
  manualType: DiscountType;
  manualValue: string;
}

interface ReceiptData {
  items: ReceiptItem[];
  note: string;
  date: string;
  /** Código del producto cuando la venta es de un solo ítem. */
  code: string | null;
}

interface SaleModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductView[];
  onSaved: () => void;
}

const discountModeOptions: { value: MovementDiscountMode; label: string }[] = [
  { value: "none", label: "Sin desc." },
  { value: "product", label: "Del producto" },
  { value: "manual", label: "Manual" },
];

/** Color del stock según su estado, igual que el badge de Inventario. */
const stockTone: Record<StockStatus, string> = {
  normal: "text-fg",
  low: "text-amber-400",
  critical: "text-red-400",
};

/** Código visible del producto (el mismo criterio que usa la etiqueta impresa). */
const codeOf = (p: ProductView): string =>
  p.internalCode || p.manualCode || `INV-${String(p.id).padStart(5, "0")}`;

/** Busca en los mismos campos que el buscador de Inventario. */
function matches(p: ProductView, term: string): boolean {
  return (
    p.name.toLowerCase().includes(term) ||
    (p.description ?? "").toLowerCase().includes(term) ||
    (p.internalCode ?? "").toLowerCase().includes(term) ||
    (p.manualCode ?? "").toLowerCase().includes(term) ||
    (p.barcode ?? "").toLowerCase().includes(term) ||
    (p.shelfLocation ?? "").toLowerCase().includes(term)
  );
}

/** True si el producto tiene un descuento configurado (activo o no) que descuenta algo. */
const hasConfiguredDiscount = (p: ProductView): boolean =>
  discountAmountFor(p.price, { ...productDiscount(p), active: true }) > 0;

export function SaleModal({ open, onClose, products, onSaved }: SaleModalProps) {
  const toast = useToast();

  // Filtros del catálogo (los avanzados se muestran con "Más filtros").
  const [search, setSearch] = useState("");
  const [onlyInStock, setOnlyInStock] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [shelfFilter, setShelfFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [lines, setLines] = useState<CartLine[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const clearFilters = () => {
    setSearch("");
    setOnlyInStock(true);
    setCategoryFilter("");
    setBrandFilter("");
    setShelfFilter("");
    setStatusFilter("");
    setMinPrice("");
    setMaxPrice("");
  };

  useEffect(() => {
    if (open) {
      clearFilters();
      setShowFilters(false);
      setLines([]);
      setNote("");
    }
  }, [open]);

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
    const term = search.trim().toLowerCase();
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
      if (term && !matches(p, term)) return false;
      return true;
    });
  }, [products, search, onlyInStock, categoryFilter, brandFilter, shelfFilter, statusFilter, minPrice, maxPrice]);

  const { page, setPage, pageCount, slice } = usePagination(filtered, PAGE_SIZE);

  const advancedCount = [categoryFilter, brandFilter, shelfFilter, statusFilter, minPrice, maxPrice].filter(
    Boolean,
  ).length;
  const filtersActive = !!search || !onlyInStock || advancedCount > 0;

  const addProduct = (p: ProductView) => {
    if (p.quantity <= 0) return;
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === p.id);
      // Si ya está en la venta, se suma una unidad en lugar de repetir la línea.
      if (idx >= 0) {
        const next = [...prev];
        const current = Number(next[idx].qty) || 0;
        next[idx] = { ...next[idx], qty: String(Math.min(p.quantity, current + 1)) };
        return next;
      }
      return [
        ...prev,
        {
          product: p,
          qty: "1",
          // Si el producto tiene descuento activo, la venta lo trae precargado.
          discountMode: discountAmountFor(p.price, productDiscount(p)) > 0 ? "product" : "none",
          manualType: "percent",
          manualValue: "",
        },
      ];
    });
  };

  const updateLine = (id: number, patch: Partial<CartLine>) =>
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));

  /** Suma o resta al contador de la línea, sin pasarse del stock disponible. */
  const stepQty = (id: number, delta: number) =>
    setLines((prev) =>
      prev.map((l) => {
        if (l.product.id !== id) return l;
        const next = Math.min(l.product.quantity, Math.max(0, (Number(l.qty) || 0) + delta));
        return { ...l, qty: String(next) };
      }),
    );

  const removeLine = (id: number) => setLines((prev) => prev.filter((l) => l.product.id !== id));

  // Cálculo por línea con la misma función que usa el servicio al guardar.
  const computed = useMemo(
    () =>
      lines.map((l) => {
        const qty = Number(l.qty) || 0;
        const sale = saleInfoFor(l.product, {
          productId: l.product.id,
          quantity: qty,
          discountMode: l.discountMode,
          manualDiscountType: l.manualType,
          manualDiscountValue: Number(l.manualValue) || 0,
        });
        const discountAmount = sale.unitPrice - sale.finalUnitPrice;
        return {
          line: l,
          sale,
          discountAmount,
          grossTotal: Math.round(sale.unitPrice * qty),
          invalidQty: qty <= 0,
          insufficient: qty > l.product.quantity,
          belowCost: discountAmount > 0 && sale.finalUnitPrice < l.product.cost,
        };
      }),
    [lines],
  );

  const subtotal = computed.reduce((sum, c) => sum + c.grossTotal, 0);
  const total = computed.reduce((sum, c) => sum + c.sale.saleTotal, 0);
  const discountTotal = Math.max(0, subtotal - total);
  const totalUnits = computed.reduce((sum, c) => sum + (Number(c.line.qty) || 0), 0);
  const hasErrors = computed.some((c) => c.invalidQty || c.insufficient || c.belowCost);

  const save = async () => {
    if (lines.length === 0) return toast.error("Agrega al menos un producto a la venta");
    const bad = computed.find((c) => c.invalidQty || c.insufficient || c.belowCost);
    if (bad) {
      if (bad.invalidQty) return toast.error(`Ingresa una cantidad válida para "${bad.line.product.name}"`);
      if (bad.insufficient) {
        const u = unitShort[toUnit(bad.line.product.unit)];
        return toast.error(
          `Stock insuficiente de "${bad.line.product.name}": solo hay ${formatNumber(bad.line.product.quantity)} ${u}`,
        );
      }
      return toast.error(`El descuento de "${bad.line.product.name}" deja el precio por debajo del costo`);
    }

    setSaving(true);
    try {
      const result = await createSale({
        lines: lines.map((l) => ({
          productId: l.product.id,
          quantity: Number(l.qty) || 0,
          discountMode: l.discountMode,
          manualDiscountType: l.manualType,
          manualDiscountValue: Number(l.manualValue) || 0,
        })),
        note,
      });

      const items: ReceiptItem[] = result.lines.flatMap((r) => {
        const p = products.find((x) => x.id === r.productId);
        return p ? [{ name: p.name, unit: unitShort[toUnit(p.unit)], sale: r.sale }] : [];
      });

      toast.success(result.lines.length === 1 ? "Venta registrada" : `Venta registrada (${result.lines.length} productos)`);
      onSaved();
      setReceipt({
        items,
        note: note.trim(),
        date: new Date().toISOString(),
        code: lines.length === 1 ? codeOf(lines[0].product) : null,
      });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar la venta");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Registrar venta"
        subtitle="Busca los productos en el catálogo y ajusta el resumen de la venta"
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving || lines.length === 0 || hasErrors}>
              <ShoppingCart size={16} />
              {saving ? "Guardando..." : `Registrar venta · ${formatCurrency(total)}`}
            </Button>
          </>
        }
      >
        <div class="grid grid-cols-1 gap-5 lg:h-[64vh] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* ───────── Catálogo: filtros + tabla ───────── */}
          <section class="flex min-h-0 flex-col gap-3">
            <div class="shrink-0 rounded-xl border border-border bg-panel-2 p-3">
              <div class="flex flex-col gap-2.5">
                <SearchInput
                  placeholder="Buscar por nombre, código o estante..."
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
                    <Select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter((e.target as HTMLSelectElement).value)}
                    >
                      <option value="">Todas las categorías</option>
                      {options.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                    <Select value={brandFilter} onChange={(e) => setBrandFilter((e.target as HTMLSelectElement).value)}>
                      <option value="">Todas las marcas</option>
                      {options.brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                    <Select value={shelfFilter} onChange={(e) => setShelfFilter((e.target as HTMLSelectElement).value)}>
                      <option value="">Todos los estantes</option>
                      {options.shelves.map((s) => (
                        <option key={s} value={s}>
                          Estante {s}
                        </option>
                      ))}
                      {options.hasNoShelf ? <option value={NO_SHELF}>Sin estante asignado</option> : null}
                    </Select>
                    <Select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter((e.target as HTMLSelectElement).value)}
                    >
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
                          const inCart = lines.some((l) => l.product.id === p.id);
                          const noStock = p.quantity <= 0;
                          return (
                            <tr
                              key={p.id}
                              onClick={() => addProduct(p)}
                              class={cn(
                                "border-b border-border-soft last:border-0",
                                noStock ? "opacity-50" : "cursor-pointer hover:bg-hover",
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
                                  disabled={noStock}
                                  title={noStock ? "Sin stock" : inCart ? "Agregar otra unidad" : "Agregar a la venta"}
                                  aria-label={noStock ? "Sin stock" : "Agregar a la venta"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    addProduct(p);
                                  }}
                                  class={cn(
                                    "inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed",
                                    inCart
                                      ? "border-accent bg-accent/15 text-accent"
                                      : "border-border text-muted hover:bg-hover hover:text-fg",
                                  )}
                                >
                                  {inCart ? <Check size={14} /> : <Plus size={14} />}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div class="shrink-0 border-t border-border px-3 py-2">
                    <Pagination
                      page={page}
                      pageCount={pageCount}
                      total={filtered.length}
                      pageSize={PAGE_SIZE}
                      onPage={setPage}
                      label="productos"
                      compact
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* ───────── Resumen de la venta ───────── */}
          <section class="flex min-h-0 flex-col gap-3 lg:border-l lg:border-border lg:pl-5">
            <div class="flex shrink-0 items-center justify-between gap-2">
              <span class="text-xs font-medium text-muted">
                Resumen de la venta{lines.length > 0 ? ` (${lines.length})` : ""}
              </span>
              {lines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setLines([])}
                  class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition-colors hover:bg-subtle hover:text-red-400"
                >
                  <X size={13} />
                  Vaciar
                </button>
              ) : null}
            </div>

            <div class="min-h-0 flex-1 lg:overflow-y-auto">
              {computed.length === 0 ? (
                <div class="flex h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                  <ShoppingCart size={22} class="text-faint" />
                  <p class="text-sm text-muted">Aún no has agregado productos</p>
                  <p class="text-xs text-faint">Búscalos en el catálogo y haz clic para agregarlos.</p>
                </div>
              ) : (
                <div class="flex flex-col gap-2.5">
                  {computed.map(({ line, sale, discountAmount, invalidQty, insufficient, belowCost }) => {
                    const p = line.product;
                    const u = unitShort[toUnit(p.unit)];
                    const canUseProductDiscount = hasConfiguredDiscount(p);
                    return (
                      <div key={p.id} class="flex flex-col gap-2.5 rounded-lg border border-border bg-panel-2 p-3">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <div class="truncate text-[13px]" title={`${codeOf(p)} · ${p.name}`}>
                              <span class="font-semibold tabular-nums text-fg">{codeOf(p)}</span>
                              <span class="text-faint"> · </span>
                              <span class="text-muted">{p.name}</span>
                            </div>
                            <div class="truncate text-[11px] text-faint">
                              Stock: {formatNumber(p.quantity)} {u}
                            </div>
                          </div>
                          <button
                            type="button"
                            title="Quitar de la venta"
                            aria-label="Quitar de la venta"
                            onClick={() => removeLine(p.id)}
                            class="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-subtle hover:text-red-400"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {/* Cantidad + total de la línea */}
                        <div class="flex items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <div class="flex items-center rounded-lg border border-border bg-panel">
                              <button
                                type="button"
                                aria-label="Quitar una unidad"
                                onClick={() => stepQty(p.id, -1)}
                                class="flex h-8 w-8 items-center justify-center rounded-l-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                              >
                                <Minus size={14} />
                              </button>
                              {/* input propio: el de Field trae alto y padding fijos que no encajan en el stepper */}
                              <input
                                type="number"
                                min="0"
                                step="any"
                                aria-label={`Cantidad (${u})`}
                                value={line.qty}
                                onInput={(e) => updateLine(p.id, { qty: (e.target as HTMLInputElement).value })}
                                class={cn(
                                  "h-8 w-16 border-x border-border bg-transparent px-1 text-center text-sm tabular-nums",
                                  "text-fg focus:outline-none",
                                  // sin flechitas nativas: el stepper ya tiene sus botones
                                  "[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                                  insufficient || invalidQty ? "text-red-400" : "",
                                )}
                              />
                              <button
                                type="button"
                                aria-label="Agregar una unidad"
                                onClick={() => stepQty(p.id, 1)}
                                class="flex h-8 w-8 items-center justify-center rounded-r-lg text-muted transition-colors hover:bg-hover hover:text-fg"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                            <span class="text-[11px] text-faint">{u}</span>
                          </div>

                          <div class="text-right">
                            <div class="text-sm font-semibold tabular-nums text-fg">
                              {formatCurrency(sale.saleTotal)}
                            </div>
                            <div class="text-[11px] tabular-nums text-faint">
                              {discountAmount > 0 ? (
                                <>
                                  <span class="line-through">{formatCurrency(sale.unitPrice)}</span>{" "}
                                  <span class={belowCost ? "text-red-400" : "text-accent"}>
                                    {formatCurrency(sale.finalUnitPrice)}
                                  </span>{" "}
                                  c/u
                                </>
                              ) : (
                                <>{formatCurrency(sale.unitPrice)} c/u</>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Descuento */}
                        <div class="grid grid-cols-3 gap-1.5">
                          {discountModeOptions.map((opt) => {
                            const disabled = opt.value === "product" && !canUseProductDiscount;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={disabled}
                                title={disabled ? "El producto no tiene descuento configurado" : undefined}
                                onClick={() => updateLine(p.id, { discountMode: opt.value })}
                                class={cn(
                                  "rounded-lg border px-1 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                                  line.discountMode === opt.value
                                    ? "border-accent bg-accent/15 text-accent"
                                    : "border-border bg-panel text-muted hover:text-fg",
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {line.discountMode === "manual" ? (
                          <div class="grid grid-cols-2 gap-2">
                            <Field label="Tipo">
                              <Select
                                value={line.manualType}
                                onChange={(e) =>
                                  updateLine(p.id, {
                                    manualType: (e.target as HTMLSelectElement).value as DiscountType,
                                  })
                                }
                              >
                                <option value="percent">Porcentaje (%)</option>
                                <option value="amount">Monto fijo (COP)</option>
                              </Select>
                            </Field>
                            {line.manualType === "percent" ? (
                              <Field label="Descuento (%)">
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  value={line.manualValue}
                                  onInput={(e) =>
                                    updateLine(p.id, { manualValue: (e.target as HTMLInputElement).value })
                                  }
                                  placeholder="0"
                                />
                              </Field>
                            ) : (
                              <Field label="Descuento (COP)">
                                <CurrencyInput
                                  value={line.manualValue}
                                  onValueChange={(v) => updateLine(p.id, { manualValue: v })}
                                />
                              </Field>
                            )}
                          </div>
                        ) : null}

                        {insufficient ? (
                          <p class="text-[11px] text-red-400">
                            Solo hay {formatNumber(p.quantity)} {u} en stock.
                          </p>
                        ) : invalidQty ? (
                          <p class="text-[11px] text-red-400">La cantidad debe ser mayor a 0.</p>
                        ) : belowCost ? (
                          <p class="text-[11px] text-red-400">
                            El precio final queda por debajo del costo ({formatCurrency(p.cost)}). Ajusta el descuento.
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Nota + totales */}
            <div class="flex shrink-0 flex-col gap-3 border-t border-border pt-3">
              <Field label="Nota">
                <Textarea
                  value={note}
                  onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                  placeholder="Ej. Servicio OS-031, cliente, forma de pago..."
                />
              </Field>

              <div class="flex flex-col gap-1 rounded-xl border border-border bg-panel-2 px-4 py-3 text-sm">
                <div class="flex items-center justify-between text-muted">
                  <span>
                    Subtotal
                    {totalUnits > 0 ? <span class="text-faint"> · {formatNumber(totalUnits)} und.</span> : null}
                  </span>
                  <span class="tabular-nums text-fg">{formatCurrency(subtotal)}</span>
                </div>
                {discountTotal > 0 ? (
                  <div class="flex items-center justify-between text-muted">
                    <span>Descuentos</span>
                    <span class="tabular-nums text-fg">− {formatCurrency(discountTotal)}</span>
                  </div>
                ) : null}
                <div class="mt-1 flex items-center justify-between border-t border-border pt-2 text-base font-semibold">
                  <span class="text-fg">Total</span>
                  <span class="tabular-nums text-accent">{formatCurrency(total)}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </Modal>

      <SaleReceiptModal
        open={receipt != null}
        onClose={() => setReceipt(null)}
        items={receipt?.items ?? []}
        note={receipt?.note ?? ""}
        date={receipt?.date ?? ""}
        code={receipt?.code ?? null}
      />
    </>
  );
}
