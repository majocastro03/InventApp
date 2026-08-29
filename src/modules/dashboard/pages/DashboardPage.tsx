import { Package, AlertTriangle, AlertOctagon, Wallet, ArrowLeftRight } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card, CardHeader } from "@/shared/components/ui/Card";
import { AreaChart } from "@/shared/components/AreaChart";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact, formatDateTime, localDay, todayISO } from "@/shared/utils/format";
import { listProducts, computeStats } from "@/modules/products/services/productService";
import type { ProductView } from "@/modules/products/types";
import { listMovements, weeklyMovementSummary } from "@/modules/inventory-movements/services/movementService";
import { MovementBadge, signedQty } from "@/modules/inventory-movements/components/MovementBadge";
import { CombinedImportButton } from "@/modules/imports/components/CombinedImportButton";

interface Breakdown {
  label: string;
  count: number;
}

/** Agrupa productos por una clave de texto y devuelve los conteos ordenados desc. */
function groupCount(rows: ProductView[], keyFn: (p: ProductView) => string): Breakdown[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = keyFn(r);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export function DashboardPage() {
  const { data, loading, reload } = useAsync(async () => {
    const [prodRows, movements, weekly] = await Promise.all([
      listProducts("general"),
      listMovements(),
      weeklyMovementSummary(),
    ]);
    return {
      stats: computeStats(prodRows),
      byCategory: groupCount(prodRows, (p) => p.categoryName ?? "Sin categoría"),
      bySupplier: groupCount(prodRows, (p) => p.supplierName ?? "Sin proveedor"),
      movements,
      weekly,
    };
  }, []);

  const today = todayISO();
  const movementsToday = data?.movements.filter((m) => localDay(m.createdAt) === today).length ?? 0;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Resumen general del inventario"
        action={<CombinedImportButton onImported={reload} />}
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label="Total Productos"
              value={data.stats.totalProducts}
              hint="Ver inventario"
              icon={Package}
              tone="blue"
              href="/inventario"
            />
            <StatCard
              label="Bajo Stock"
              value={data.stats.lowStockCount}
              hint="Requieren reposición"
              icon={AlertTriangle}
              tone="amber"
              href="/inventario?estado=low"
            />
            <StatCard
              label="Crítico"
              value={data.stats.criticalCount}
              hint="Stock muy bajo"
              icon={AlertOctagon}
              tone="red"
              href="/inventario?estado=critical"
            />
            <StatCard
              label="Valor Inventario"
              value={formatCurrencyCompact(data.stats.inventoryValue)}
              hint={formatCurrency(data.stats.inventoryValue)}
              icon={Wallet}
              tone="emerald"
            />
            <StatCard
              label="Movimientos Hoy"
              value={movementsToday}
              hint="Entradas, ventas y ajustes"
              icon={ArrowLeftRight}
              tone="purple"
            />
          </div>

          <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Productos por categoría" subtitle="Distribución del inventario" />
              <div class="px-5 pb-5 pt-1">
                <BreakdownList items={data.byCategory} emptyText="Sin productos registrados" />
              </div>
            </Card>

            <Card>
              <CardHeader title="Productos por proveedor" subtitle="Referencias por proveedor" />
              <div class="px-5 pb-5 pt-1">
                <BreakdownList items={data.bySupplier} emptyText="Sin productos registrados" />
              </div>
            </Card>
          </div>

          <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card class="lg:col-span-2">
              <CardHeader title="Movimientos de la semana" subtitle="Unidades movidas por día" />
              <div class="px-4 pb-4 pt-2">
                <AreaChart points={data.weekly} formatValue={(n) => `${Math.round(n)}`} />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Últimos Movimientos"
                action={
                  <a href="/movimientos" class="text-sm font-medium text-accent hover:underline">
                    Ver todos →
                  </a>
                }
              />
              <div class="flex flex-col gap-1 px-3 py-3">
                {data.movements.slice(0, 6).map((m) => (
                  <div key={m.id} class="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-hover">
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-medium text-fg">{m.productName}</div>
                      {m.productDescription ? (
                        <div class="truncate text-xs text-muted" title={m.productDescription}>
                          {m.productDescription}
                        </div>
                      ) : null}
                      <div class="text-xs text-faint">{formatDateTime(m.createdAt)}</div>
                    </div>
                    <span
                      class={
                        "text-sm font-semibold " +
                        (m.quantity > 0 ? "text-emerald-400" : m.quantity < 0 ? "text-red-400" : "text-muted")
                      }
                    >
                      {signedQty(m.quantity)}
                    </span>
                    <MovementBadge type={m.type} />
                  </div>
                ))}
                {data.movements.length === 0 ? (
                  <p class="px-3 py-6 text-center text-sm text-muted">Sin movimientos registrados</p>
                ) : null}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

/** Lista de conteos con barra proporcional (top 7). */
function BreakdownList({ items, emptyText }: { items: Breakdown[]; emptyText: string }) {
  if (items.length === 0) {
    return <p class="py-6 text-center text-sm text-muted">{emptyText}</p>;
  }
  const top = items.slice(0, 7);
  const max = Math.max(...top.map((i) => i.count), 1);

  return (
    <div class="flex flex-col gap-2.5">
      {top.map((item) => (
        <div key={item.label} class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-sm">
            <span class="truncate pr-2 text-fg">{item.label}</span>
            <span class="tabular-nums text-muted">{item.count}</span>
          </div>
          <div class="h-1.5 overflow-hidden rounded-full bg-subtle">
            <div class="h-full rounded-full bg-accent" style={{ width: `${(item.count / max) * 100}%` }} />
          </div>
        </div>
      ))}
      {items.length > top.length ? (
        <p class="pt-1 text-xs text-faint">+{items.length - top.length} más</p>
      ) : null}
    </div>
  );
}
