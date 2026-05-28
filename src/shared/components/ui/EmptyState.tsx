import type { ComponentChildren } from "preact";
import type { LucideIcon } from "lucide-preact";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ComponentChildren;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div class="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div class="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04] text-muted">
        <Icon size={24} />
      </div>
      <div>
        <p class="font-medium text-fg">{title}</p>
        {description ? <p class="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
