import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Boxes } from "lucide-preact";
import "@/styles/global.css";
import { ToastProvider } from "@/shared/components/ui/Toast";
import { AuthProvider } from "@/shared/auth/AuthContext";
import { ThemeProvider } from "@/shared/theme/ThemeContext";
import { Spinner } from "@/shared/components/ui/Spinner";
import { AppRouter } from "@/app/router";
import { initDb } from "@/shared/db/client";

function Splash({ error }: { error?: string }) {
  return (
    <div class="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-bg text-fg">
      <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-blue-600/20">
        <Boxes size={30} class="text-white" />
      </div>
      <div class="text-lg font-semibold tracking-tight">InventApp</div>
      {error ? (
        <p class="max-w-md text-center text-sm text-red-400">No se pudo iniciar la base de datos: {error}</p>
      ) : (
        <div class="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Iniciando...
        </div>
      )}
    </div>
  );
}

function Root() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initDb()
      .then(() => setReady(true))
      .catch((e) => {
        console.error(e);
        setError(e instanceof Error ? e.message : String(e));
      });
  }, []);

  if (error) return <Splash error={error} />;
  if (!ready) return <Splash />;

  return (
    <ToastProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ToastProvider>
  );
}

render(
  <ThemeProvider>
    <Root />
  </ThemeProvider>,
  document.getElementById("root")!,
);
