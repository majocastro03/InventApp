import { useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { Search, User, LogOut, Sun, Moon } from "lucide-preact";
import { useAuth } from "@/shared/auth/AuthContext";
import { useTheme } from "@/shared/theme/ThemeContext";

export function Topbar() {
  const { route } = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState("");

  const submit = (e: Event) => {
    e.preventDefault();
    const q = query.trim();
    route(q ? `/inventario?q=${encodeURIComponent(q)}` : "/inventario");
  };

  return (
    <header class="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-bg/80 px-6 backdrop-blur">
      <form class="relative w-full max-w-md" onSubmit={submit}>
        <Search size={16} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input
          class="h-9 w-full rounded-lg border border-border bg-panel-2 pl-9 pr-3 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none"
          placeholder="Buscar productos, categorías..."
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        />
      </form>

      <div class="ml-auto flex items-center gap-3">
        <button
          class="rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-fg"
          aria-label={theme === "dark" ? "Activar modo claro" : "Activar modo oscuro"}
          title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
          onClick={toggle}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div class="flex items-center gap-2.5 pl-1">
          <div class="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white">
            <User size={16} />
          </div>
          <div class="leading-tight">
            <div class="text-sm font-medium text-fg">{user?.name ?? user?.username ?? "Usuario"}</div>
            <div class="text-xs text-faint">{user?.role === "admin" ? "Administrador" : "Usuario"}</div>
          </div>
        </div>
        <button
          class="rounded-lg p-2 text-muted transition-colors hover:bg-hover hover:text-red-400"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          onClick={logout}
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}
