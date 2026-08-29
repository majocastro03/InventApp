import { useMemo, useState } from "preact/hooks";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Download,
  Receipt,
  Scale,
  ShoppingCart,
} from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { AlphabetFilter, initialOf } from "@/shared/components/AlphabetFilter";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { useAsync } from "@/shared/hooks/useAsync";
import { cn } from "@/shared/utils/cn";
import { formatCurrency, formatDateTime, localDay } from "@/shared/utils/format";
import { unitShort, toUnit } from "@/shared/utils/units";
import { saleCode, type MovementType, type Sale } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listMovements, listSales, receiptItemsFor } from "../services/movementService";
import type { MovementView, ReceiptItem } from "../types";
import { MovementBadge, signedQty } from "../components/MovementBadge";
import { MovementFormModal } from "../components/MovementFormModal";
import { MovementsExportModal } from "../components/MovementsExportModal";
import { codeOf } from "../components/ProductCatalog";
import { SaleModal } from "../components/SaleModal";
import { SaleReceiptModal } from "../components/SaleReceiptModal";

/** Movimiento de un solo producto abierto desde el encabezado (la venta tiene su propio modal). */
type StockModal = "in" | "adjustment";

/**
 * Una fila del historial: una entrada/ajuste suelto, o una venta con todas sus salidas
 * agrupadas en una sola fila desplegable.
 */
type Row =
  | { kind: "movement"; key: string; movement: MovementView }
  | { kind: "sale"; key: string; sale: Sale; lines: MovementView[] };

interface ReceiptData {
  items: ReceiptItem[];
  note: string;
  date: string;
  /** Código del producto para el código de barras; solo en ventas de un solo ítem. */
  code: string | null;
  saleCode: string;
}

export function MovementsPage() {
  const [stockModal, setStockModal] = useState<StockModal | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | MovementType>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [expanded, setExpanded] = useState<number[]>([]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const { data, loading, reload } = useAsync(async () => {
    const [movements, salesRows, products] = await Promise.all([listMovements(), listSales(), listProducts()]);
    return { movements, sales: salesRows, products };
  }, []);

  const noProducts = !data || data.products.length === 0;

  const initials = useMemo(
    () => new Set((data?.movements ?? []).map((m) => initialOf(m.productName))),
    [data],
  );

  // Los movimientos vienen de la más reciente a la más antigua: la primera salida de cada
  // venta define la posición de su fila, y las demás se le van agregando.
  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const saleById = new Map(data.sales.map((s) => [s.id, s]));
    const grouped = new Map<number, MovementView[]>();
    const result: Row[] = [];

    for (const m of data.movements) {
      const sale = m.type === "out" && m.saleId != null ? saleById.get(m.saleId) : undefined;
      if (!sale) {
        result.push({ kind: "movement", key: `m${m.id}`, movement: m });
        continue;
      }
      const existing = grouped.get(sale.id);
      if (existing) {
        existing.push(m);
        continue;
      }
      const lines = [m];
      grouped.set(sale.id, lines);
      result.push({ kind: "sale", key: `s${sale.id}`, sale, lines });
    }
    return result;
  }, [data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const lines = row.kind === "sale" ? row.lines : [row.movement];
      const type: MovementType = row.kind === "sale" ? "out" : row.movement.type;
      const createdAt = row.kind === "sale" ? row.sale.createdAt : row.movement.createdAt;
      const note = row.kind === "sale" ? row.sale.note : row.movement.note;

      if (typeFilter && type !== typeFilter) return false;
      if (letter && !lines.some((m) => initialOf(m.productName) === letter)) return false;
      const day = localDay(createdAt);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      if (term) {
        const matchesTerm =
          lines.some(
            (m) =>
              m.productName.toLowerCase().includes(term) ||
              (m.productDescription ?? "").toLowerCase().includes(term),
          ) ||
          (note ?? "").toLowerCase().includes(term) ||
          (row.kind === "sale" && saleCode(row.sale.id).toLowerCase().includes(term));
        if (!matchesTerm) return false;
      }
      return true;
    });
  }, [rows, search, letter, typeFilter, dateFrom, dateTo]);

  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered);

  const filtersActive = !!search || !!letter || !!typeFilter || !!dateFrom || !!dateTo;
  const clearFilters = () => {
    setSearch("");
    setLetter("");
    setTypeFilter("");
    setDateFrom("");
    setDateTo("");
  };

  const toggleSale = (id: number) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  /** Reimprime el recibo con los precios y descuentos que se guardaron en la venta. */
  const openReceipt = (sale: Sale, lines: MovementView[]) => {
    if (!data) return;
    const units = new Map(data.products.map((p) => [p.id, unitShort[toUnit(p.unit)]]));
    const single = lines.length === 1 ? data.products.find((p) => p.id === lines[0].productId) : undefined;
    setReceipt({
      items: receiptItemsFor(lines, units),
      note: sale.note ?? "",
      date: sale.createdAt ?? "",
      code: single ? codeOf(single) : null,
      saleCode: saleCode(sale.id),
    });
  };

  const qtyTone = (q: number) => (q > 0 ? "text-emerald-400" : q < 0 ? "text-red-400" : "text-muted");

  return (
    <div>
      <PageHeader
        title="Movimientos"
        subtitle="Entradas, ventas y ajustes de stock"
        action={
          <div class="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setExportOpen(true)} disabled={!data}>
              <Download size={16} />
              Descargar Excel
            </Button>
            <Button variant="secondary" onClick={() => setStockModal("in")} disabled={noProducts}>
              <ArrowDownToLine size={16} />
              Entrada
            </Button>
            <Button onClick={() => setSaleOpen(true)} disabled={noProducts}>
              <ShoppingCart size={16} />
              Venta
            </Button>
            <Button variant="secondary" onClick={() => setStockModal("adjustment")} disabled={noProducts}>
              <Scale size={16} />
              Ajuste
            </Button>
          </div>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={rows.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Buscar" class="sm:col-span-2">
                <SearchInput
                  placeholder="Buscar por producto, descripción, nota o número de venta..."
                  value={search}
                  onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                />
              </Field>
              <Field label="Tipo de movimiento">
                <Select value={typeFilter} onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value as "" | MovementType)}>
                  <option value="">Todos los tipos</option>
                  <option value="in">Entradas</option>
                  <option value="out">Ventas</option>
                  <option value="adjustment">Ajustes</option>
                </Select>
              </Field>
              <div class="grid grid-cols-2 gap-2">
                <Field label="Desde">
                  <Input type="date" value={dateFrom} onInput={(e) => setDateFrom((e.target as HTMLInputElement).value)} />
                </Field>
                <Field label="Hasta">
                  <Input type="date" value={dateTo} onInput={(e) => setDateTo((e.target as HTMLInputElement).value)} />
                </Field>
              </div>
            </div>
            <AlphabetFilter value={letter} onChange={setLetter} available={initials} />
          </FilterBar>

          <Card>
            <PageSizeBar
              pageSize={pageSize}
              onPageSize={setPageSize}
              total={filtered.length}
              label="movimientos"
            />
            {filtered.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title="Sin movimientos"
                description="No hay movimientos que coincidan con el filtro."
              />
            ) : (
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                    <th class="px-6 py-3 font-medium">Fecha</th>
                    <th class="px-6 py-3 font-medium">Producto</th>
                    <th class="px-6 py-3 text-center font-medium">Tipo</th>
                    <th class="px-6 py-3 text-center font-medium">Cantidad</th>
                    <th class="px-6 py-3 text-center font-medium">Stock resultante</th>
                    <th class="px-6 py-3 text-right font-medium">Total</th>
                    <th class="px-6 py-3 font-medium">Nota</th>
                    <th class="px-4 py-3">
                      <span class="sr-only">Recibo</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {slice.map((row) => {
                    if (row.kind === "movement") {
                      const m = row.movement;
                      return (
                        <tr key={row.key} class="border-b border-border-soft last:border-0 hover:bg-hover">
                          <td class="px-6 py-3.5 whitespace-nowrap text-muted">{formatDateTime(m.createdAt)}</td>
                          <td class="px-6 py-3.5">
                            <div class="max-w-[22rem] truncate font-medium text-fg" title={m.productName}>
                              {m.productName}
                            </div>
                            {m.productDescription ? (
                              <div class="max-w-[22rem] text-[11px] leading-tight text-faint">
                                {m.productDescription}
                              </div>
                            ) : null}
                          </td>
                          <td class="px-6 py-3.5 text-center">
                            <MovementBadge type={m.type} />
                          </td>
                          <td class={cn("px-6 py-3.5 text-center font-semibold tabular-nums", qtyTone(m.quantity))}>
                            {signedQty(m.quantity)}
                          </td>
                          <td class="px-6 py-3.5 text-center tabular-nums text-fg">{m.resultingQty}</td>
                          <td class="px-6 py-3.5 text-right text-faint">—</td>
                          <td class="px-6 py-3.5 text-muted">{m.note || "—"}</td>
                          <td class="px-4 py-3.5" />
                        </tr>
                      );
                    }

                    const { sale, lines } = row;
                    const multi = lines.length > 1;
                    const open = expanded.includes(sale.id);
                    const totalQty = lines.reduce((sum, l) => sum + l.quantity, 0);

                    // Se devuelve un arreglo (no un fragmento) para que cada fila lleve su propia
                    // key: la de la venta y, si está desplegada, una por producto.
                    return [
                      <tr
                        key={row.key}
                        onClick={() => (multi ? toggleSale(sale.id) : undefined)}
                        class={cn(
                          "border-b border-border-soft last:border-0 hover:bg-hover",
                          multi ? "cursor-pointer" : "",
                        )}
                      >
                        <td class="px-6 py-3.5 whitespace-nowrap text-muted">{formatDateTime(sale.createdAt)}</td>
                        <td class="px-6 py-3.5">
                          <div class="flex items-center gap-1.5">
                            {multi ? (
                              open ? (
                                <ChevronDown size={15} class="shrink-0 text-muted" />
                              ) : (
                                <ChevronRight size={15} class="shrink-0 text-muted" />
                              )
                            ) : (
                              <span class="w-[15px] shrink-0" />
                            )}
                            <span class="max-w-[22rem] truncate font-medium text-fg">
                              {multi ? `Venta de ${lines.length} productos` : lines[0].productName}
                            </span>
                          </div>
                          {!multi && lines[0].productDescription ? (
                            <div class="max-w-[22rem] pl-[22px] text-[11px] leading-tight text-faint">
                              {lines[0].productDescription}
                            </div>
                          ) : null}
                          <div class="pl-[22px] text-[11px] tabular-nums text-faint">{saleCode(sale.id)}</div>
                        </td>
                        <td class="px-6 py-3.5 text-center">
                          <MovementBadge type="out" />
                        </td>
                        <td class={cn("px-6 py-3.5 text-center font-semibold tabular-nums", qtyTone(totalQty))}>
                          {signedQty(totalQty)}
                        </td>
                        <td class="px-6 py-3.5 text-center tabular-nums text-fg">
                          {multi ? <span class="text-faint">—</span> : lines[0].resultingQty}
                        </td>
                        <td class="px-6 py-3.5 text-right font-semibold tabular-nums text-fg">
                          {formatCurrency(sale.total)}
                        </td>
                        <td class="px-6 py-3.5 text-muted">{sale.note || "—"}</td>
                        <td class="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            title="Ver / reimprimir recibo"
                            aria-label="Ver o reimprimir el recibo de la venta"
                            onClick={(e) => {
                              e.stopPropagation();
                              openReceipt(sale, lines);
                            }}
                            class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted transition-colors hover:bg-hover hover:text-fg"
                          >
                            <Receipt size={15} />
                          </button>
                        </td>
                      </tr>,
                      ...(multi && open
                        ? lines.map((l) => (
                            <tr
                              key={`${row.key}-${l.id}`}
                              class="border-b border-border-soft bg-subtle/40 last:border-0"
                            >
                              <td class="px-6 py-2.5" />
                              <td class="px-6 py-2.5 pl-12 text-[13px] text-muted">
                                <div>{l.productName}</div>
                                {l.productDescription ? (
                                  <div class="max-w-[22rem] text-[11px] leading-tight text-faint">
                                    {l.productDescription}
                                  </div>
                                ) : null}
                              </td>
                              <td class="px-6 py-2.5" />
                              <td class={cn("px-6 py-2.5 text-center tabular-nums", qtyTone(l.quantity))}>
                                {signedQty(l.quantity)}
                              </td>
                              <td class="px-6 py-2.5 text-center tabular-nums text-muted">{l.resultingQty}</td>
                              <td class="px-6 py-2.5 text-right tabular-nums text-muted">
                                {formatCurrency(l.saleTotal)}
                                {l.finalUnitPrice !== l.unitPrice ? (
                                  <div class="text-[11px] text-faint">
                                    <span class="line-through">{formatCurrency(l.unitPrice)}</span>{" "}
                                    {formatCurrency(l.finalUnitPrice)} c/u
                                  </div>
                                ) : (
                                  <div class="text-[11px] text-faint">{formatCurrency(l.unitPrice)} c/u</div>
                                )}
                              </td>
                              <td class="px-6 py-2.5" />
                              <td class="px-4 py-2.5" />
                            </tr>
                          ))
                        : []),
                    ];
                  })}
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
                  label="movimientos"
                />
              </div>
            ) : null}
          </Card>
        </div>
      )}

      <MovementFormModal
        open={stockModal != null}
        onClose={() => setStockModal(null)}
        type={stockModal ?? "in"}
        products={data?.products ?? []}
        onSaved={reload}
      />

      <SaleModal
        open={saleOpen}
        onClose={() => setSaleOpen(false)}
        products={data?.products ?? []}
        onSaved={reload}
      />

      <MovementsExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        movements={data?.movements ?? []}
      />

      <SaleReceiptModal
        open={receipt != null}
        onClose={() => setReceipt(null)}
        items={receipt?.items ?? []}
        note={receipt?.note ?? ""}
        date={receipt?.date ?? ""}
        code={receipt?.code ?? null}
        saleCode={receipt?.saleCode}
        reprint
      />
    </div>
  );
}
