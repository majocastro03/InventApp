import { useEffect, useState } from "preact/hooks";
import { isTauri } from "@tauri-apps/api/core";
import { Building2, FolderOpen, Save, ScrollText } from "lucide-preact";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Textarea } from "@/shared/components/ui/Field";
import { ImageInput } from "@/shared/components/ui/ImageInput";
import { LoadingPanel } from "@/shared/components/ui/Spinner";
import { useToast } from "@/shared/components/ui/Toast";
import { useAsync } from "@/shared/hooks/useAsync";
import { describeError } from "@/shared/utils/errors";
import { logDirPath, openLogFolder } from "@/shared/utils/log";
import { nitVerificationDigit } from "@/modules/suppliers/nit";
import { getCompany, saveCompany } from "../services/companyService";

interface FormState {
  name: string;
  legalName: string;
  nit: string;
  regime: string;
  address: string;
  city: string;
  phone: string;
  mobile: string;
  email: string;
  website: string;
  legalNote: string;
  logo: string | null;
}

const emptyForm = (): FormState => ({
  name: "",
  legalName: "",
  nit: "",
  regime: "",
  address: "",
  city: "",
  phone: "",
  mobile: "",
  email: "",
  website: "",
  legalNote: "",
  logo: null,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SettingsPage() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(getCompany, []);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  // Ruta del log: solo existe en la app de escritorio.
  const { data: logDir } = useAsync(() => (isTauri() ? logDirPath() : Promise.resolve(null)), []);

  useEffect(() => {
    if (!data) return;
    setForm({
      name: data.name ?? "",
      legalName: data.legalName ?? "",
      nit: data.nit ?? "",
      regime: data.regime ?? "",
      address: data.address ?? "",
      city: data.city ?? "",
      phone: data.phone ?? "",
      mobile: data.mobile ?? "",
      email: data.email ?? "",
      website: data.website ?? "",
      legalNote: data.legalNote ?? "",
      logo: data.logo ?? null,
    });
  }, [data]);

  const set = (key: keyof FormState) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value }));
  const setDigits = (key: keyof FormState) => (e: Event) =>
    setForm((prev) => ({ ...prev, [key]: (e.target as HTMLInputElement).value.replace(/\D/g, "") }));

  // Dígito de verificación DIAN, calculado a partir del NIT.
  const dv = form.nit ? nitVerificationDigit(form.nit) : null;

  const save = async (e: Event) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("El nombre de la empresa es obligatorio");
    if (form.email && !EMAIL_RE.test(form.email.trim())) return toast.error("El correo no tiene un formato válido");

    setSaving(true);
    try {
      await saveCompany({
        name: form.name.trim(),
        legalName: form.legalName.trim() || null,
        nit: form.nit.trim() || null,
        verificationDigit: form.nit.trim() && dv != null ? String(dv) : null,
        regime: form.regime.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        phone: form.phone.trim() || null,
        mobile: form.mobile.trim() || null,
        email: form.email.trim() || null,
        website: form.website.trim() || null,
        legalNote: form.legalNote.trim() || null,
        logo: form.logo,
      });
      toast.success("Datos de la empresa guardados");
      await reload();
    } catch (err) {
      toast.error("No se pudieron guardar los datos");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const openLogs = async () => {
    try {
      await openLogFolder();
    } catch (err) {
      console.error("No se pudo abrir la carpeta de registros:", err);
      toast.error(`No se pudo abrir la carpeta: ${describeError(err)}`);
    }
  };

  return (
    <div>
      <PageHeader title="Configuración" subtitle="Datos legales y comerciales de la empresa (aparecen en los recibos)" />

      {loading ? (
        <LoadingPanel />
      ) : (
        <Card class="p-6">
          <form class="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={save}>
            <div class="sm:col-span-2 flex items-center gap-2 text-sm font-medium text-fg">
              <Building2 size={18} class="text-accent" />
              Empresa
            </div>

            <Field label="Logo" class="sm:col-span-2">
              <ImageInput
                value={form.logo}
                onChange={(img) => setForm((prev) => ({ ...prev, logo: img }))}
                shape="wide"
                maxSize={480}
                hint="Opcional. Se muestra en el encabezado del recibo."
              />
            </Field>

            <Field label="Nombre comercial" required class="sm:col-span-2">
              <Input value={form.name} onInput={set("name")} placeholder="Ej. Taller de Maquinaria Pesada" autofocus />
            </Field>

            <Field label="Razón social" class="sm:col-span-2" hint="Nombre legal registrado (si difiere del comercial)">
              <Input value={form.legalName} onInput={set("legalName")} placeholder="Ej. Servicios Industriales S.A.S" />
            </Field>

            <div class="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-[1fr_7rem]">
              <Field label="NIT" hint="Solo números">
                <Input value={form.nit} onInput={setDigits("nit")} inputMode="numeric" placeholder="Ej. 900123456" />
              </Field>
              <Field label="DV" hint="Automático">
                <Input value={dv != null ? String(dv) : ""} readOnly disabled placeholder="—" class="text-center" />
              </Field>
            </div>

            <Field label="Responsabilidad tributaria" class="sm:col-span-2" hint="Ej. Responsable de IVA / No responsable de IVA">
              <Input value={form.regime} onInput={set("regime")} placeholder="Ej. No responsable de IVA" />
            </Field>

            <Field label="Dirección">
              <Input value={form.address} onInput={set("address")} placeholder="Ej. Calle 33 # 28-73" />
            </Field>

            <Field label="Ciudad">
              <Input value={form.city} onInput={set("city")} placeholder="Ej. Bucaramanga - Santander" />
            </Field>

            <Field label="Teléfono">
              <Input value={form.phone} onInput={setDigits("phone")} inputMode="numeric" maxLength={10} placeholder="Ej. 6076455858" />
            </Field>

            <Field label="Celular">
              <Input value={form.mobile} onInput={setDigits("mobile")} inputMode="numeric" maxLength={10} placeholder="Ej. 3001234567" />
            </Field>

            <Field label="Correo">
              <Input type="email" value={form.email} onInput={set("email")} placeholder="correo@empresa.com" />
            </Field>

            <Field label="Sitio web">
              <Input value={form.website} onInput={set("website")} placeholder="www.empresa.com" />
            </Field>

            <Field label="Nota legal (pie del recibo)" class="sm:col-span-2" hint="Texto libre que se imprime al final del recibo">
              <Textarea value={form.legalNote} onInput={set("legalNote")} placeholder="Ej. Documento equivalente. No es factura electrónica." rows={2} />
            </Field>

            <div class="sm:col-span-2 flex justify-end">
              <Button onClick={save} disabled={saving}>
                <Save size={16} />
                {saving ? "Guardando..." : "Guardar cambios"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Registros: sirve para diagnosticar fallas en el equipo del usuario. */}
      <Card class="mt-6 p-6">
        <div class="flex flex-col gap-4">
          <div class="flex items-center gap-2 text-sm font-medium text-fg">
            <ScrollText size={18} class="text-accent" />
            Registros de la aplicación
          </div>

          {isTauri() ? (
            <>
              <p class="text-sm text-muted">
                InventApp guarda un archivo <span class="font-medium text-fg">inventapp.log</span> con los
                errores y las acciones importantes (movimientos, importaciones, respaldos). Si algo falla en
                un equipo, este archivo dice por qué.
              </p>
              <div class="flex flex-col gap-1.5">
                <span class="text-xs font-medium text-muted">Carpeta</span>
                <code class="select-all break-all rounded-lg border border-border bg-panel-2 px-3 py-2 text-xs text-fg">
                  {logDir ?? "Consultando..."}
                </code>
              </div>
              <div class="flex justify-end">
                <Button variant="secondary" onClick={openLogs} disabled={!logDir}>
                  <FolderOpen size={16} />
                  Abrir carpeta de registros
                </Button>
              </div>
            </>
          ) : (
            <p class="text-sm text-muted">
              El archivo de registros solo existe en la app de escritorio. En el navegador los mensajes
              quedan en la consola del desarrollador.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
