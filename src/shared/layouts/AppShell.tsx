import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { useToast } from "@/shared/components/ui/Toast";
import { runScheduledBackupIfDue } from "@/modules/backups/services/backupService";

export function AppShell({ children }: { children: ComponentChildren }) {
  const toast = useToast();

  useEffect(() => {
    // Respaldo automático: al abrir la app, si la programación lo indica.
    const timer = setTimeout(() => {
      void runScheduledBackupIfDue().then((done) => {
        if (done) toast.success("Respaldo automático completado");
      });
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div class="flex h-screen w-screen overflow-hidden bg-bg text-fg">
      <Sidebar />
      <div class="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main class="flex-1 overflow-y-auto px-8 py-7">
          <div class="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
