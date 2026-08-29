import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { Plus, Wrench, Clock, Wallet, HardHat, Pencil, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { StatCard } from "@/shared/components/ui/StatCard";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { AlphabetFilter, initialOf } from "@/shared/components/AlphabetFilter";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import { formatCurrency, formatCurrencyCompact } from "@/shared/utils/format";
import { listProducts } from "@/modules/products/services/productService";
import { listRemanufactures, computeStats, deleteRemanufacture } from "../services/remanufactureService";
import type { RemanufactureView } from "../types";
import { RemanufactureFormModal } from "../components/RemanufactureFormModal";

export function RemanufacturesPage() {
  const toast = useToast();

  const [search, setSearch] = useState<string>("");
  const [letter, setLetter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RemanufactureView | null>(null);
  const [toDelete, setToDelete] = useState<RemanufactureView | null>(null);

  const { data, loading, reload } = useAsync(async () => {
    const [remanufactures, products] = await Promise.all([listRemanufactures(), listProducts()]);
    return { remanufactures, products };
  }, []);

  const stats = useMemo(() => (data ? computeStats(data.remanufactures) : null), [data]);

  const employees = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.remanufactures.map((r) => r.employeeName).filter((n): n is string => !!n))].sort();
  }, [data]);

  const initials = useMemo(
    () => new Set((data?.remanufactures ?? []).map((r) => initialOf(r.name))),
    [data],
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.remanufactures.filter((r) => {
      if (letter && initialOf(r.name) !== letter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (employeeFilter && r.employeeName !== employeeFilter) return false;
      const day = (r.entryDate ?? "").slice(0, 10);
      if (dateFrom && (!day || day < dateFrom)) return false;
      if (dateTo && (!day || day > dateTo)) return false;
      if (term) {
        return (
          r.name.toLowerCase().includes(term) ||
          (r.employeeName ?? "").toLowerCase().includes(term) ||
          (r.baseProductName ?? "").toLowerCase().includes(term) ||
          (r.baseProductDescription ?? "").toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [data, search, letter, statusFilter, employeeFilter, dateFrom, dateTo]);

  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered);

  const filtersActive = !!search || !!letter || !!statusFilter || !!employeeFilter || !!dateFrom || !!dateTo;
  const clearFilters = () => {
    setSearch("");
    setLetter("");
    setStatusFilter("");
    setEmployeeFilter("");
    setDateFrom("");
    setDateTo("");
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (r: RemanufactureView) => {
    setEditing(r);
    setFormOpen(true);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteRemanufacture(toDelete.id);
      toast.success("Remanufactura eliminada");
      await reload();
    } catch (err) {
      toast.error("No se pudo eliminar la remanufactura");
      console.error(err);
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Remanufacturados"
        subtitle="Productos remanufacturados y reparados"
        action={
          <Button onClick={openCreate}>
            <Plus size={16} />
            Nueva Remanufactura
          </Button>
        }
      />

      {loading || !data || !stats ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total" value={stats.total} icon={Wrench} tone="purple" />
            <StatCard label="En Proceso" value={stats.inProcess} hint="Reparaciones abiertas" icon={Clock} tone="amber" />
            <StatCard
              label="Inversión Total"
              value={formatCurrencyCompact(stats.totalInvested)}
              hint={formatCurrency(stats.totalInvested)}
              icon={Wallet}
              tone="emerald"
            />
            <StatCard
              label="Mano de Obra"
              value={formatCurrencyCompact(stats.totalLabor)}
              hint={formatCurrency(stats.totalLabor)}
              icon={HardHat}
              tone="blue"
            />
          </div>

          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.remanufactures.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <SearchInput
                class="sm:col-span-2 lg:col-span-3"
                placeholder="Buscar por nombre, empleado o producto base..."
                value={search}
                onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
              />
              <Field label="Estado">
                <Select value={statusFilter} onChange={(e) => setStatusFilter((e.target as HTMLSelectElement).value)}>
                  <option value="">Cualquier estado</option>
                  <option value="in_process">En proceso</option>
                  <option value="finished">Terminado</option>
                </Select>
              </Field>
              <Field label="Empleado">
                <Select value={employeeFilter} onChange={(e) => setEmployeeFilter((e.target as HTMLSelectElement).value)}>
                  <option value="">Todos los empleados</option>
                  {employees.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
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
              label="remanufacturas"
            />
            {filtered.length === 0 ? (
              <EmptyState
                icon={Wrench}
                title="Sin remanufacturas"
                description={search ? "No hay remanufacturas que coincidan con la búsqueda." : "Aún no has registrado productos remanufacturados."}
                action={
                  <Button onClick={openCreate}>
                    <Plus size={16} />
                    Nueva Remanufactura
                  </Button>
                }
              />
            ) : (
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                      <th class="px-6 py-3 font-medium">Producto</th>
                      <th class="px-6 py-3 font-medium">Empleado</th>
                      <th class="px-6 py-3 text-center font-medium">Materiales</th>
                      <th class="px-6 py-3 text-right font-medium">Mano de obra</th>
                      <th class="px-6 py-3 text-right font-medium">Costo total</th>
                      <th class="px-6 py-3 text-right font-medium">Precio venta</th>
                      <th class="px-6 py-3 text-center font-medium">Estado</th>
                      <th class="px-6 py-3 text-right font-medium">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((r) => (
                      <tr key={r.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                        <td class="px-6 py-3.5">
                          <div class="flex items-center gap-3">
                            {r.image ? (
                              <img
                                src={r.image}
                                alt={r.name}
                                class="h-10 w-10 shrink-0 rounded-md border border-border-soft bg-white object-contain"
                              />
                            ) : null}
                            <div>
                              <div class="font-medium text-fg">{r.name}</div>
                              <div class="max-w-[20rem] text-xs text-faint">
                                {r.baseProductName
                                  ? `Base: ${r.baseProductName}${r.baseProductDescription ? ` · ${r.baseProductDescription}` : ""}`
                                  : "—"}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td class="px-6 py-3.5 text-muted">{r.employeeName ?? "—"}</td>
                        <td class="px-6 py-3.5 text-center tabular-nums text-muted">{r.materials.length}</td>
                        <td class="px-6 py-3.5 text-right tabular-nums text-muted">{formatCurrency(r.laborCost)}</td>
                        <td class="px-6 py-3.5 text-right tabular-nums text-fg">{formatCurrency(r.totalCost)}</td>
                        <td class="px-6 py-3.5 text-right tabular-nums text-emerald-400">{formatCurrency(r.salePrice)}</td>
                        <td class="px-6 py-3.5 text-center">
                          {r.status === "finished" ? (
                            <Badge tone="success">Terminado</Badge>
                          ) : (
                            <Badge tone="warning">En proceso</Badge>
                          )}
                        </td>
                        <td class="px-6 py-3.5">
                          <div class="flex items-center justify-end gap-1">
                            <IconAction label="Editar" onClick={() => openEdit(r)}>
                              <Pencil size={16} />
                            </IconAction>
                            <IconAction label="Eliminar" danger onClick={() => setToDelete(r)}>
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
            {filtered.length > 0 && pageSize !== "all" ? (
              <div class="border-t border-border px-6 py-3">
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  total={filtered.length}
                  pageSize={pageSize}
                  onPage={setPage}
                  label="remanufacturas"
                />
              </div>
            ) : null}
          </Card>
        </div>
      )}

      <RemanufactureFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        remanufacture={editing}
        products={data?.products ?? []}
        onSaved={reload}
      />

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar remanufactura"
        message={`¿Seguro que deseas eliminar "${toDelete?.name}"? Esta acción también borra sus materiales registrados.`}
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
