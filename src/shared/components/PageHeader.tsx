import type { ComponentChildren } from "preact";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ComponentChildren;
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-fg">{title}</h1>
        {subtitle ? <p class="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div class="shrink-0">{action}</div> : null}
    </div>
  );
}
