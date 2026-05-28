import type { ComponentChildren } from "preact";
import { cn } from "@/shared/utils/cn";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "purple";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-white/[0.06] text-muted",
  success: "bg-emerald-500/15 text-emerald-400",
  warning: "bg-amber-500/15 text-amber-400",
  danger: "bg-red-500/15 text-red-400",
  info: "bg-blue-500/15 text-blue-400",
  purple: "bg-purple-500/15 text-purple-400",
};

interface BadgeProps {
  tone?: BadgeTone;
  class?: string;
  children?: ComponentChildren;
}

export function Badge({ tone = "neutral", class: className, children }: BadgeProps) {
  return (
    <span
      class={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
