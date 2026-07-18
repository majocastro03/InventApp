import { useState } from "preact/hooks";
import { LogIn } from "lucide-preact";
import { Button } from "@/shared/components/ui/Button";
import { Field, Input } from "@/shared/components/ui/Field";
import { useToast } from "@/shared/components/ui/Toast";
import { useAuth } from "@/shared/auth/AuthContext";
import { useTheme } from "@/shared/theme/ThemeContext";

export function LoginPage() {
  const toast = useToast();
  const { login } = useAuth();
  const { theme } = useTheme();
  const logoSrc = theme === "dark" ? "/logo-white.svg" : "/logo-dark.svg";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error("Ingresa usuario y contraseña");
      return;
    }
    setSubmitting(true);
    try {
      const ok = await login(username, password);
      if (!ok) toast.error("Usuario o contraseña incorrectos");
    } catch (err) {
      toast.error("No se pudo iniciar sesión");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="flex h-screen w-screen items-center justify-center bg-bg px-4 text-fg">
      <div class="w-full max-w-sm">
        <div class="mb-8 flex flex-col items-center gap-3">
          <div class="h-14 w-14 overflow-hidden rounded-2xl">
            <img src={logoSrc} alt="InventApp" class="h-full w-full object-contain" />
          </div>
          <div class="text-center">
            <div class="text-xl font-semibold tracking-tight">InventApp</div>
            <p class="mt-1 text-sm text-muted">Inicia sesión para continuar</p>
          </div>
        </div>

        <form class="flex flex-col gap-4 rounded-2xl border border-border bg-panel p-6 shadow-xl" onSubmit={submit}>
          <Field label="Usuario">
            <Input
              value={username}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              placeholder="admin"
              autocomplete="username"
              autofocus
            />
          </Field>

          <Field label="Contraseña">
            <Input
              type="password"
              value={password}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              placeholder="••••••"
              autocomplete="current-password"
            />
          </Field>

          <Button type="submit" disabled={submitting} class="mt-1 w-full">
            <LogIn size={16} />
            {submitting ? "Ingresando..." : "Ingresar"}
          </Button>
        </form>
      </div>
    </div>
  );
}
