import { useEffect, useState } from "preact/hooks";
import {
  Cloud,
  CloudOff,
  DatabaseBackup,
  HardDriveDownload,
  Monitor,
  RefreshCw,
  ShieldCheck,
} from "lucide-preact";
import { isTauri } from "@tauri-apps/api/core";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card, CardHeader } from "@/shared/components/ui/Card";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input, Select } from "@/shared/components/ui/Field";
import { Badge } from "@/shared/components/ui/Badge";
import { LoadingPanel, Spinner } from "@/shared/components/ui/Spinner";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { ErrorDialog } from "@/shared/components/ui/ErrorDialog";
import { useToast } from "@/shared/components/ui/Toast";
import { formatDateTime } from "@/shared/utils/format";
import { describeError } from "@/shared/utils/errors";
import {
  loadConfig,
  saveConfig,
  type BackupConfig,
  type BackupSchedule,
  type Frequency,
} from "../services/backupStore";
import { connect, disconnect, listBackups, type DriveFile } from "../services/googleDrive";
import { backupNow, restoreBackup, nextOccurrence } from "../services/backupService";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function fmtSize(s?: string): string {
  if (!s) return "";
  const n = Number(s);
  if (n >= 1_048_576) return `${(n / 1_048_576).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

interface ErrorInfo {
  title: string;
  message?: string;
  detail: string;
}

export function RespaldosPage() {
  const toast = useToast();
  const [cfg, setCfg] = useState<BackupConfig | null>(null);
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);

  // Muestra un error largo (p. ej. respuestas de Google) en un diálogo con opción de copiar.
  const showError = (title: string, e: unknown) =>
    setErrorInfo({
      title,
      message: "Comparte este detalle con soporte si el problema continúa.",
      detail: describeError(e),
    });

  // Conexión
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [connecting, setConnecting] = useState(false);

  // Respaldo / restauración
  const [backuping, setBackuping] = useState(false);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [toRestore, setToRestore] = useState<DriveFile | null>(null);

  // Programación (borrador editable)
  const [schedule, setSchedule] = useState<BackupSchedule | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const connected = !!cfg?.refreshToken;

  useEffect(() => {
    if (!isTauri()) return;
    loadConfig().then((c) => {
      setCfg(c);
      setClientId(c.clientId);
      setClientSecret(c.clientSecret);
      setSchedule(c.schedule);
    });
  }, []);

  useEffect(() => {
    if (connected) void refreshFiles();
  }, [connected]);

  async function refreshFiles() {
    setLoadingFiles(true);
    try {
      setFiles(await listBackups());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo listar los respaldos");
    } finally {
      setLoadingFiles(false);
    }
  }

  async function handleConnect() {
    if (!clientId.trim() || !clientSecret.trim()) {
      return toast.error("Pega el Client ID y el Client Secret de Google Cloud");
    }
    setConnecting(true);
    try {
      await connect(clientId.trim(), clientSecret.trim());
      setCfg(await loadConfig());
      toast.success("Google Drive conectado");
    } catch (e) {
      showError("No se pudo conectar con Google Drive", e);
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    await disconnect();
    setCfg(await loadConfig());
    setFiles([]);
    toast.success("Google Drive desconectado");
  }

  async function handleBackupNow() {
    setBackuping(true);
    try {
      await backupNow();
      setCfg(await loadConfig());
      await refreshFiles();
      toast.success("Respaldo subido a Google Drive");
    } catch (e) {
      showError("No se pudo crear el respaldo", e);
    } finally {
      setBackuping(false);
    }
  }

  async function handleRestore() {
    if (!toRestore) return;
    try {
      await restoreBackup(toRestore.id);
      // La app se reinicia; este código normalmente no continúa.
    } catch (e) {
      showError("No se pudo restaurar el respaldo", e);
      setToRestore(null);
    }
  }

  async function handleSaveSchedule() {
    if (!schedule) return;
    setSavingSchedule(true);
    try {
      const next = await saveConfig({ schedule });
      setCfg(next);
      toast.success("Programación guardada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la programación");
    } finally {
      setSavingSchedule(false);
    }
  }

  function patchSchedule(patch: Partial<BackupSchedule>) {
    setSchedule((s) => (s ? { ...s, ...patch } : s));
  }

  if (!isTauri()) {
    return (
      <div>
        <PageHeader title="Respaldos" subtitle="Copia de seguridad en Google Drive" />
        <Card>
          <EmptyState
            icon={Monitor}
            title="Disponible solo en la app de escritorio"
            description="Los respaldos en Google Drive funcionan en la aplicación instalada (o con 'npm run tauri dev'), no en el modo navegador."
          />
        </Card>
      </div>
    );
  }

  if (!cfg || !schedule) {
    return (
      <div>
        <PageHeader title="Respaldos" subtitle="Copia de seguridad en Google Drive" />
        <LoadingPanel />
      </div>
    );
  }

  const next = nextOccurrence({ ...cfg, schedule });

  return (
    <div>
      <PageHeader title="Respaldos" subtitle="Copia de seguridad de tu inventario en Google Drive" />

      <div class="flex flex-col gap-6">
        {/* Conexión */}
        <Card>
          <CardHeader
            title="Conexión con Google Drive"
            subtitle="Inicia sesión con tu cuenta de Google para guardar y recuperar respaldos."
            action={
              connected ? (
                <Badge tone="success">
                  <Cloud size={13} class="mr-1" /> Conectado
                </Badge>
              ) : (
                <Badge tone="neutral">
                  <CloudOff size={13} class="mr-1" /> Sin conectar
                </Badge>
              )
            }
          />
          <div class="p-6 pt-4">
            {connected ? (
              <div class="flex items-center justify-between gap-4">
                <div class="flex items-center gap-2 text-sm text-muted">
                  <ShieldCheck size={16} class="text-emerald-400" />
                  Conectado desde {formatDateTime(cfg.connectedAt)}
                </div>
                <Button variant="secondary" onClick={handleDisconnect}>
                  Desconectar
                </Button>
              </div>
            ) : (
              <div class="flex flex-col gap-4">
                <p class="text-sm text-muted">
                  Pega las credenciales OAuth que creaste en Google Cloud (tipo "App de escritorio").
                </p>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Client ID">
                    <Input
                      value={clientId}
                      onInput={(e) => setClientId((e.target as HTMLInputElement).value)}
                      placeholder="xxxxx.apps.googleusercontent.com"
                    />
                  </Field>
                  <Field label="Client Secret">
                    <Input
                      value={clientSecret}
                      onInput={(e) => setClientSecret((e.target as HTMLInputElement).value)}
                      placeholder="GOCSPX-..."
                    />
                  </Field>
                </div>
                <div>
                  <Button onClick={handleConnect} disabled={connecting}>
                    {connecting ? <Spinner /> : <Cloud size={16} />}
                    {connecting ? "Conectando..." : "Conectar Google Drive"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Respaldo manual */}
        <Card>
          <CardHeader
            title="Respaldo manual"
            subtitle="Sube una copia de la base de datos ahora mismo."
            action={
              <Button onClick={handleBackupNow} disabled={!connected || backuping}>
                {backuping ? <Spinner /> : <DatabaseBackup size={16} />}
                {backuping ? "Respaldando..." : "Respaldar ahora"}
              </Button>
            }
          />
          <div class="p-6 pt-4 text-sm text-muted">
            Último respaldo: <span class="text-fg">{formatDateTime(cfg.lastBackupAt)}</span>
          </div>
        </Card>

        {/* Programación automática */}
        <Card>
          <CardHeader
            title="Respaldo automático"
            subtitle="Se ejecuta al abrir la app cuando ya tocaba según esta programación."
          />
          <div class="p-6 pt-4 flex flex-col gap-4">
            <label class="flex items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={schedule.enabled}
                onChange={(e) => patchSchedule({ enabled: (e.target as HTMLInputElement).checked })}
              />
              Activar respaldo automático
            </label>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Frecuencia">
                <Select
                  value={schedule.frequency}
                  disabled={!schedule.enabled}
                  onChange={(e) =>
                    patchSchedule({ frequency: (e.target as HTMLSelectElement).value as Frequency })
                  }
                >
                  <option value="daily">Diario</option>
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensual</option>
                </Select>
              </Field>

              {schedule.frequency === "weekly" && (
                <Field label="Día de la semana">
                  <Select
                    value={String(schedule.dayOfWeek)}
                    disabled={!schedule.enabled}
                    onChange={(e) =>
                      patchSchedule({ dayOfWeek: Number((e.target as HTMLSelectElement).value) })
                    }
                  >
                    {DAYS.map((d, i) => (
                      <option value={String(i)}>{d}</option>
                    ))}
                  </Select>
                </Field>
              )}

              {schedule.frequency === "monthly" && (
                <Field label="Día del mes (1–28)">
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={schedule.dayOfMonth}
                    disabled={!schedule.enabled}
                    onInput={(e) =>
                      patchSchedule({ dayOfMonth: Number((e.target as HTMLInputElement).value) })
                    }
                  />
                </Field>
              )}

              <Field label="Hora">
                <Input
                  type="time"
                  value={schedule.time}
                  disabled={!schedule.enabled}
                  onInput={(e) => patchSchedule({ time: (e.target as HTMLInputElement).value })}
                />
              </Field>
            </div>

            {schedule.enabled && next && (
              <p class="text-xs text-faint">
                Próximo respaldo previsto: {formatDateTime(next.toISOString())} (se hará la próxima vez
                que abras la app después de esa fecha).
              </p>
            )}

            <div>
              <Button onClick={handleSaveSchedule} disabled={savingSchedule}>
                {savingSchedule ? "Guardando..." : "Guardar programación"}
              </Button>
            </div>
          </div>
        </Card>

        {/* Historial */}
        <Card>
          <CardHeader
            title="Respaldos en Google Drive"
            subtitle="Se conservan los últimos 5 respaldos."
            action={
              <Button variant="secondary" onClick={refreshFiles} disabled={!connected || loadingFiles}>
                <RefreshCw size={15} />
                Actualizar
              </Button>
            }
          />
          <div class="p-2">
            {!connected ? (
              <EmptyState
                icon={CloudOff}
                title="Sin conexión"
                description="Conecta Google Drive para ver tus respaldos."
              />
            ) : loadingFiles ? (
              <LoadingPanel />
            ) : files.length === 0 ? (
              <EmptyState
                icon={DatabaseBackup}
                title="Aún no hay respaldos"
                description="Crea tu primer respaldo con 'Respaldar ahora'."
              />
            ) : (
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                    <th class="px-4 py-3 font-medium">Respaldo</th>
                    <th class="px-4 py-3 font-medium">Fecha</th>
                    <th class="px-4 py-3 font-medium">Tamaño</th>
                    <th class="px-4 py-3 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((f) => (
                    <tr key={f.id} class="border-b border-border-soft last:border-0 hover:bg-hover">
                      <td class="px-4 py-3 font-medium text-fg">{f.name}</td>
                      <td class="px-4 py-3 text-muted">{formatDateTime(f.createdTime)}</td>
                      <td class="px-4 py-3 text-muted">{fmtSize(f.size)}</td>
                      <td class="px-4 py-3">
                        <div class="flex items-center justify-end">
                          <Button variant="secondary" size="sm" onClick={() => setToRestore(f)}>
                            <HardDriveDownload size={14} />
                            Restaurar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={toRestore != null}
        title="Restaurar respaldo"
        message={
          <>
            Vas a reemplazar la base de datos actual con el respaldo{" "}
            <strong class="text-fg">{toRestore?.name}</strong>. Los datos actuales que no estén en ese
            respaldo se perderán y la aplicación se reiniciará. ¿Continuar?
          </>
        }
        confirmLabel="Restaurar y reiniciar"
        onConfirm={handleRestore}
        onCancel={() => setToRestore(null)}
      />

      <ErrorDialog
        open={errorInfo != null}
        onClose={() => setErrorInfo(null)}
        title={errorInfo?.title}
        message={errorInfo?.message}
        detail={errorInfo?.detail}
      />
    </div>
  );
}
