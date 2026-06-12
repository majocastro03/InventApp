import { useEffect, useMemo, useState } from "preact/hooks";
import { Plus, Truck, Pencil, Trash2 } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { FilterBar, SearchInput } from "@/shared/components/Filters";
import { Badge } from "@/shared/components/ui/Badge";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import type { Supplier, SupplierDocType, SupplierPersonType } from "@/shared/db/schema";
import { listProducts } from "@/modules/products/services/productService";
import { listSuppliers, createSupplier, updateSupplier, deleteSupplier } from "../services/supplierService";
import { nitVerificationDigit } from "../nit";

interface SupplierForm {
  name: string;
  personType: string;
  docType: string;
  docNumber: string;
  address: string;
  phone: string;
  mobile: string;
  email: string;
}

const emptyForm = (): SupplierForm => ({
  name: "",
  personType: "juridica",
  docType: "nit",
  docNumber: "",
  address: "",
  phone: "",
  mobile: "",
  email: "",
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PERSON_LABEL: Record<SupplierPersonType, string> = { natural: "Natural", juridica: "Jurídica" };

function docLabel(s: Supplier): string | null {
  if (!s.docNumber) return null;
  if (s.docType === "nit") return `NIT ${s.docNumber}${s.verificationDigit ? `-${s.verificationDigit}` : ""}`;
  return `C.C. ${s.docNumber}`;
}

function metaLine(s: Supplier): string {
  const person = PERSON_LABEL[(s.personType as SupplierPersonType) ?? "juridica"];
  const doc = docLabel(s);
  return doc ? `${doc} · ${person}` : person;
}

export function SuppliersPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const [suppliers, products] = await Promise.all([listSuppliers(), listProducts()]);
    const counts = new Map<number, number>();
    for (const p of products) if (p.supplierId != null) counts.set(p.supplierId, (counts.get(p.supplierId) ?? 0) + 1);
    return { suppliers, counts };
  }, []);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierForm>(emptyForm());
  const [toDelete, setToDelete] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [personFilter, setPersonFilter] = useState("");
  const [docFilter, setDocFilter] = useState("");
  const [usageFilter, setUsageFilter] = useState("");

  const filtered = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.suppliers.filter((s) => {
      if (personFilter && (s.personType ?? "juridica") !== personFilter) return false;
      if (docFilter && (s.docType ?? "nit") !== docFilter) return false;
      const count = data.counts.get(s.id) ?? 0;
      if (usageFilter === "with" && count === 0) return false;
      if (usageFilter === "without" && count > 0) return false;
      if (term) {
        return (
          s.name.toLowerCase().includes(term) ||
          (s.docNumber ?? "").toLowerCase().includes(term) ||
          (s.email ?? "").toLowerCase().includes(term) ||
          (s.phone ?? "").includes(term) ||
          (s.mobile ?? "").includes(term) ||
          (s.address ?? "").toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [data, search, personFilter, docFilter, usageFilter]);

  const filtersActive = !!search || !!personFilter || !!docFilter || !!usageFilter;
  const clearFilters = () => {
    setSearch("");
    setPersonFilter("");
    setDocFilter("");
    setUsageFilter("");
  };

  useEffect(() => {
    if (open) {
      setForm(
        editing
          ? {
              name: editing.name,
              personType: editing.personType ?? "juridica",
              docType: editing.docType ?? "nit",
              docNumber: editing.docNumber ?? "",
              address: editing.address ?? "",
              phone: editing.phone ?? "",
              mobile: editing.mobile ?? "",
              email: editing.email ?? "",
            }
          : emptyForm(),
      );
    }
  }, [open, editing]);

  const set = (key: keyof SupplierForm) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));

  // Numeric-only fields: strip anything that isn't a digit as the user types.
  const setDigits = (key: keyof SupplierForm) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value.replace(/\D/g, "") }));

  const dv = useMemo(
    () => (form.docType === "nit" ? nitVerificationDigit(form.docNumber) : null),
    [form.docType, form.docNumber],
  );

  const save = async (e: Event) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("El nombre o razón social es obligatorio");
    if (form.phone && !/^\d{6,10}$/.test(form.phone)) return toast.error("El teléfono debe tener entre 6 y 10 dígitos");
    if (form.mobile && !/^\d{10}$/.test(form.mobile)) return toast.error("El celular debe tener 10 dígitos");
    if (form.email && !EMAIL_RE.test(form.email.trim())) return toast.error("El correo no tiene un formato válido");

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        personType: form.personType as SupplierPersonType,
        docType: form.docType as SupplierDocType,
        docNumber: form.docNumber.trim() || null,
        verificationDigit: form.docType === "nit" && form.docNumber.trim() && dv != null ? String(dv) : null,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        mobile: form.mobile.trim() || null,
        email: form.email.trim() || null,
      };
      if (editing) {
        await updateSupplier(editing.id, payload);
        toast.success("Proveedor actualizado");
      } else {
        await createSupplier(payload);
        toast.success("Proveedor creado");
      }
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error("No se pudo guardar el proveedor");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (s: Supplier) => {
    const count = data?.counts.get(s.id) ?? 0;
    if (count > 0) return toast.error(`No se puede eliminar: ${count} producto(s) usan este proveedor`);
    setToDelete(s);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteSupplier(toDelete.id);
      toast.success("Proveedor eliminado");
      await reload();
    } catch (err) {
      toast.error("No se pudo eliminar");
      console.error(err);
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Proveedores"
        subtitle="Contactos y datos de tus proveedores"
        action={
          <Button onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus size={16} />
            Agregar Proveedor
          </Button>
        }
      />

      {loading || !data ? (
        <LoadingPanel />
      ) : (
        <div class="flex flex-col gap-6">
          <FilterBar active={filtersActive} onClear={clearFilters} shown={filtered.length} total={data.suppliers.length}>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SearchInput
                class="sm:col-span-2 lg:col-span-4"
                placeholder="Buscar por nombre, documento, correo, teléfono o dirección..."
                value={search}
                onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
              />
              <Select value={personFilter} onChange={(e) => setPersonFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Toda persona</option>
                <option value="juridica">Jurídica</option>
                <option value="natural">Natural</option>
              </Select>
              <Select value={docFilter} onChange={(e) => setDocFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todo documento</option>
                <option value="nit">NIT</option>
                <option value="cc">Cédula</option>
              </Select>
              <Select value={usageFilter} onChange={(e) => setUsageFilter((e.target as HTMLSelectElement).value)}>
                <option value="">Todos</option>
                <option value="with">Con productos</option>
                <option value="without">Sin productos</option>
              </Select>
            </div>
          </FilterBar>

          <Card>
            {filtered.length === 0 ? (
              <EmptyState
                icon={Truck}
                title="Sin proveedores"
                description={filtersActive ? "No hay proveedores que coincidan con el filtro." : "Registra tu primer proveedor."}
              />
            ) : (
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                    <th class="px-6 py-3 font-medium">Proveedor</th>
                    <th class="px-6 py-3 font-medium">Teléfono</th>
                    <th class="px-6 py-3 font-medium">Celular</th>
                    <th class="px-6 py-3 font-medium">Correo</th>
                    <th class="px-6 py-3 text-center font-medium">Productos</th>
                    <th class="px-6 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => (
                    <tr key={s.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                      <td class="px-6 py-3.5">
                        <div class="font-medium text-fg">{s.name}</div>
                        <div class="text-xs text-faint">{metaLine(s)}</div>
                      </td>
                      <td class="px-6 py-3.5 tabular-nums text-muted">{s.phone || "—"}</td>
                      <td class="px-6 py-3.5 tabular-nums text-muted">{s.mobile || "—"}</td>
                      <td class="px-6 py-3.5 text-muted">{s.email || "—"}</td>
                      <td class="px-6 py-3.5 text-center">
                        <Badge tone="neutral">{data.counts.get(s.id) ?? 0}</Badge>
                      </td>
                      <td class="px-6 py-3.5">
                        <div class="flex items-center justify-end gap-1">
                          <button title="Editar" onClick={() => { setEditing(s); setOpen(true); }} class="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-fg">
                            <Pencil size={16} />
                          </button>
                          <button title="Eliminar" onClick={() => requestDelete(s)} class="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-red-400">
                            <Trash2 size={16} />
                          </button>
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

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Editar proveedor" : "Nuevo proveedor"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </>
        }
      >
        <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={save}>
          <Field label="Nombre o Razón Social" required class="sm:col-span-2">
            <Input value={form.name} onInput={set("name")} placeholder="Ej. Repuestos Andinos S.A.S" autofocus />
          </Field>

          <Field label="Tipo de persona">
            <Select value={form.personType} onChange={set("personType")}>
              <option value="juridica">Jurídica</option>
              <option value="natural">Natural</option>
            </Select>
          </Field>

          <Field label="Tipo de documento">
            <Select value={form.docType} onChange={set("docType")}>
              <option value="nit">NIT</option>
              <option value="cc">Cédula</option>
            </Select>
          </Field>

          {form.docType === "nit" ? (
            <div class="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-[1fr_7rem]">
              <Field label="NIT" hint="Solo números">
                <Input value={form.docNumber} onInput={setDigits("docNumber")} inputMode="numeric" placeholder="Ej. 900123456" />
              </Field>
              <Field label="DV" hint="Automático">
                <Input value={dv != null ? String(dv) : ""} readOnly disabled placeholder="—" class="text-center" />
              </Field>
            </div>
          ) : (
            <Field label="Número de cédula" hint="Solo números" class="sm:col-span-2">
              <Input value={form.docNumber} onInput={setDigits("docNumber")} inputMode="numeric" placeholder="Solo números" />
            </Field>
          )}

          <Field label="Teléfono" hint="Opcional · 6 a 10 dígitos">
            <Input value={form.phone} onInput={setDigits("phone")} inputMode="numeric" maxLength={10} placeholder="Ej. 6014567890" />
          </Field>

          <Field label="Celular" hint="Opcional · 10 dígitos">
            <Input value={form.mobile} onInput={setDigits("mobile")} inputMode="numeric" maxLength={10} placeholder="Ej. 3001234567" />
          </Field>

          <Field label="Correo" class="sm:col-span-2">
            <Input type="email" value={form.email} onInput={set("email")} placeholder="correo@empresa.com" />
          </Field>

          <Field label="Dirección" class="sm:col-span-2">
            <Input value={form.address} onInput={set("address")} placeholder="Ciudad y dirección" />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={toDelete != null}
        title="Eliminar proveedor"
        message={`¿Eliminar el proveedor "${toDelete?.name}"?`}
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
