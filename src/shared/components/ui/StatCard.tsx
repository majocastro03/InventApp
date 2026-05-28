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
}

export function StatCard({ label, value, hint, icon: Icon, tone = "blue" }: StatCardProps) {
  return (
    <div class="rounded-xl border border-border bg-panel p-5">
      <div class="flex items-start justify-between">
        <span class="text-sm text-muted">{label}</span>
        <Icon size={20} class={cn("shrink-0", iconTones[tone])} />
      </div>
      <div class="mt-3 text-3xl font-semibold tracking-tight text-fg">{value}</div>
      {hint ? <div class="mt-1.5 text-xs text-faint">{hint}</div> : null}
    </div>
  );
}
