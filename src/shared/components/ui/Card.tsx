import type { ComponentChildren } from "preact";
import { cn } from "@/shared/utils/cn";

interface CardProps {
  class?: string;
  children?: ComponentChildren;
}

export function Card({ class: className, children }: CardProps) {
  return <div class={cn("rounded-xl border border-border bg-panel", className)}>{children}</div>;
}

interface CardHeaderProps {
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  action?: ComponentChildren;
  class?: string;
}

export function CardHeader({ title, subtitle, action, class: className }: CardHeaderProps) {
  return (
    <div class={cn("flex items-start justify-between gap-4 px-6 pt-5", className)}>
      <div>
        <h3 class="text-base font-semibold text-fg">{title}</h3>
        {subtitle ? <p class="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div class="shrink-0">{action}</div> : null}
    </div>
  );
}
