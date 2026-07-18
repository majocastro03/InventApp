import { useMemo, useState } from "preact/hooks";
import { Plus, ArrowLeftRight, Download } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { AlphabetFilter, initialOf } from "@/shared/components/AlphabetFilter";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatDateTime } from "@/shared/utils/format";
import type { MovementType } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listMovements } from "../services/movementService";
import { MovementBadge, signedQty } from "../components/MovementBadge";
import { MovementFormModal } from "../components/MovementFormModal";
import { MovementsExportModal } from "../components/MovementsExportModal";

export function MovementsPage() {
  const [open, setOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | MovementType>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data, loading, reload } = useAsync(async () => {
    const [movements, products] = await Promise.all([listMovements(), listProducts()]);
    return { movements, products };
  }, []);

  const initials = useMemo(
    () => new Set((data?.movements ?? []).map((m) => initialOf(m.productName))),
    [data],
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.movements.filter((m) => {
      if (letter && initialOf(m.productName) !== letter) return false;
      if (typeFilter && m.type !== typeFilter) return false;
      const day = (m.createdAt ?? "").slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      if (term) {
        const matchesTerm =
          m.productName.toLowerCase().includes(term) || (m.note ?? "").toLowerCase().includes(term);
        if (!matchesTerm) return false;
      }
      return true;
    });
  }, [data, search, letter, typeFilter, dateFrom, dateTo]);

  const filtersActive = !!search || !!letter || !!typeFilter || !!dateFrom || !!dateTo;
  const clearFilters = () => {
    setSearch("");
    setLetter("");
    setTypeFilter("");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <div>
      <PageHeader
        title="Movimientos"
        subtitle="Entradas, salidas y ajustes de stock"
        action={
          <div class="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setExportOpen(true)} disabled={!data}>
              <Download size={16} />
              Descargar Excel
            </Button>
            <Button onClick={() => setOpen(true)} disabled={!data || data.products.length === 0}>
              <Plus size={16} />
              Registrar Movimiento
            </Button>
          </div>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.movements.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Buscar" class="sm:col-span-2">
                <SearchInput
                  placeholder="Buscar por producto o nota..."
                  value={search}
                  onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                />
              </Field>
              <Field label="Tipo de movimiento">
                <Select value={typeFilter} onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value as "" | MovementType)}>
                  <option value="">Todos los tipos</option>
                  <option value="in">Entradas</option>
                  <option value="out">Salidas</option>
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
                    <th class="px-6 py-3 font-medium">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr key={m.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                      <td class="px-6 py-3.5 whitespace-nowrap text-muted">{formatDateTime(m.createdAt)}</td>
                      <td class="px-6 py-3.5 font-medium text-fg">{m.productName}</td>
                      <td class="px-6 py-3.5 text-center">
                        <MovementBadge type={m.type} />
                      </td>
                      <td
                        class={
                          "px-6 py-3.5 text-center font-semibold tabular-nums " +
                          (m.quantity > 0 ? "text-emerald-400" : m.quantity < 0 ? "text-red-400" : "text-muted")
                        }
                      >
                        {signedQty(m.quantity)}
                      </td>
                      <td class="px-6 py-3.5 text-center tabular-nums text-fg">{m.resultingQty}</td>
                      <td class="px-6 py-3.5 text-muted">{m.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      <MovementFormModal
        open={open}
        onClose={() => setOpen(false)}
        products={data?.products ?? []}
        onSaved={reload}
      />

      <MovementsExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        movements={data?.movements ?? []}
      />
    </div>
  );
}
