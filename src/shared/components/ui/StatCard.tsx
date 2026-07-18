import type { ComponentChildren } from "preact";
import type { LucideIcon } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

type Tone = "blue" | "emerald" | "amber" | "red" | "purple";

const iconTones: Record<Tone, string> = {
  blue: "text-blue-400",
  emerald: "text-emerald-400",
  amber: "text-amber-400",
  red: "text-red-400",
  purple: "text-purple-400",
};

interface StatCardProps {
  label: string;
  value: ComponentChildren;
  hint?: ComponentChildren;
  icon: LucideIcon;
  tone?: Tone;
  /** Si se pasa, la card se vuelve un enlace navegable a esta ruta. */
  href?: string;
}

export function StatCard({ label, value, hint, icon: Icon, tone = "blue", href }: StatCardProps) {
  const content = (
    <>
      <div class="flex items-start justify-between">
        <span class="text-sm text-muted">{label}</span>
        <Icon size={20} class={cn("shrink-0", iconTones[tone])} />
      </div>
      <div class="mt-3 text-3xl font-semibold tracking-tight text-fg">{value}</div>
      {hint ? <div class="mt-1.5 text-xs text-faint">{hint}</div> : null}
    </>
  );

  const base = "rounded-xl border border-border bg-panel p-5";

  if (href) {
    return (
      <a href={href} class={cn(base, "block transition-colors hover:border-accent/60 hover:bg-hover")}>
        {content}
      </a>
    );
  }

  return <div class={base}>{content}</div>;
}
