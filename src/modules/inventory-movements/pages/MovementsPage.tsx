import { useMemo, useState } from "preact/hooks";
import { Plus, ArrowLeftRight, Search } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Input, Select } from "@/shared/components/ui/Field";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatDateTime } from "@/shared/utils/format";
import type { MovementType } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listMovements } from "../services/movementService";
import { MovementBadge, signedQty } from "../components/MovementBadge";
import { MovementFormModal } from "../components/MovementFormModal";

export function MovementsPage() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | MovementType>("");

  const { data, loading, reload } = useAsync(async () => {
    const [movements, products] = await Promise.all([listMovements(), listProducts()]);
    return { movements, products };
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.movements.filter((m) => {
      if (typeFilter && m.type !== typeFilter) return false;
      if (term && !m.productName.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [data, search, typeFilter]);

  return (
    <div>
      <PageHeader
        title="Movimientos"
        subtitle="Entradas, salidas y ajustes de stock"
        action={
          <Button onClick={() => setOpen(true)} disabled={!data || data.products.length === 0}>
            <Plus size={16} />
            Registrar Movimiento
          </Button>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <Card class="p-4">
            <div class="flex flex-col gap-3 sm:flex-row">
              <div class="relative flex-1">
                <Search size={16} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <Input
                  class="pl-9"
                  placeholder="Buscar por producto..."
                  value={search}
                  onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                />
              </div>
              <Select class="sm:w-48" value={typeFilter} onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value as "" | MovementType)}>
                <option value="">Todos los tipos</option>
                <option value="in">Entradas</option>
                <option value="out">Salidas</option>
                <option value="adjustment">Ajustes</option>
              </Select>
            </div>
          </Card>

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
                    <tr key={m.id} class="border-b border-border-soft last:border-0 hover:bg-white/[0.02]">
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
    </div>
  );
}
