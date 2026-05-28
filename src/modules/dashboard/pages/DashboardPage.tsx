import { Package, AlertTriangle, Wallet, ArrowLeftRight } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card, CardHeader } from "@/shared/components/ui/Card";
import { AreaChart } from "@/shared/components/AreaChart";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact, formatDateTime, todayISO } from "@/shared/utils/format";
import { listProducts, computeStats } from "@/modules/products/services/productService";
import { listMovements, weeklyMovementSummary } from "@/modules/inventory-movements/services/movementService";
import { MovementBadge, signedQty } from "@/modules/inventory-movements/components/MovementBadge";

export function DashboardPage() {
  const { data, loading } = useAsync(async () => {
    const [prodRows, movements, weekly] = await Promise.all([
      listProducts(),
      listMovements(),
      weeklyMovementSummary(),
    ]);
    return { stats: computeStats(prodRows), movements, weekly };
  }, []);

  const today = todayISO();
  const movementsToday = data?.movements.filter((m) => (m.createdAt ?? "").slice(0, 10) === today).length ?? 0;

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Resumen general del inventario" />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Productos"
              value={data.stats.totalProducts}
              hint="Referencias activas"
              icon={Package}
              tone="blue"
            />
            <StatCard
              label="Bajo Stock"
              value={data.stats.lowStockCount}
              hint="Requieren reposición"
              icon={AlertTriangle}
              tone="amber"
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
              hint="Entradas, salidas y ajustes"
              icon={ArrowLeftRight}
              tone="purple"
            />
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
                  <div key={m.id} class="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-white/[0.03]">
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-medium text-fg">{m.productName}</div>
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
