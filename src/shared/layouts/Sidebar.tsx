import { useLocation } from "preact-iso";
import { navItems } from "@/app/nav";
import { cn } from "@/shared/utils/cn";
import { useTheme } from "@/shared/theme/ThemeContext";
import { useAuth } from "@/shared/auth/AuthContext";

export function Sidebar() {
  const { path } = useLocation();
  const { theme } = useTheme();
  const { user } = useAuth();
  const logoSrc = theme === "dark" ? "/logo-white.svg" : "/logo-dark.svg";

  const items = navItems.filter((item) => !item.adminOnly || user?.role === "admin");

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <aside class="flex h-full w-60 shrink-0 flex-col border-r border-border bg-sidebar">
      <div class="flex h-16 items-center gap-2.5 px-5">
        <div class="h-9 w-9 overflow-hidden rounded-lg">
          <img src={logoSrc} alt="InventApp" class="h-full w-full object-contain" />
        </div>
        <span class="text-lg font-semibold tracking-tight text-fg">InventApp</span>
      </div>

      <nav class="flex flex-1 flex-col gap-1 px-3 py-3">
        {items.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <a
              key={item.href}
              href={item.href}
              class={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-accent/15 font-medium text-accent"
                  : "text-muted hover:bg-hover hover:text-fg",
              )}
            >
              <Icon size={18} class="shrink-0" />
              {item.label}
            </a>
          );
        })}
      </nav>

      <div class="border-t border-border px-5 py-4 text-xs text-faint">
        InventApp · v{__APP_VERSION__}
      </div>
    </aside>
  );
}
