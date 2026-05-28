import { useLocation } from "preact-iso";
import { Boxes } from "lucide-preact";
import { navItems } from "@/app/nav";
import { cn } from "@/shared/utils/cn";

export function Sidebar() {
  const { path } = useLocation();

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <aside class="flex h-full w-60 shrink-0 flex-col border-r border-border bg-sidebar">
      <div class="flex h-16 items-center gap-2.5 px-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-blue-600/20">
          <Boxes size={20} class="text-white" />
        </div>
        <span class="text-lg font-semibold tracking-tight text-fg">InventApp</span>
      </div>

      <nav class="flex flex-1 flex-col gap-1 px-3 py-3">
        {navItems.map((item) => {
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
                  : "text-muted hover:bg-white/[0.04] hover:text-fg",
              )}
            >
              <Icon size={18} class="shrink-0" />
              {item.label}
            </a>
          );
        })}
      </nav>

      <div class="border-t border-border px-5 py-4 text-xs text-faint">
        InventApp · v0.1.0
        <div class="mt-0.5">Taller de maquinaria pesada</div>
      </div>
    </aside>
  );
}
