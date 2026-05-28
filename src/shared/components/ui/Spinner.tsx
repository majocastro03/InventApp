import { Loader2 } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

export function Spinner({ class: className, size = 18 }: { class?: string; size?: number }) {
  return <Loader2 size={size} class={cn("animate-spin text-muted", className)} />;
}

export function LoadingPanel({ label = "Cargando..." }: { label?: string }) {
  return (
    <div class="flex items-center justify-center gap-2 px-6 py-16 text-sm text-muted">
      <Spinner />
      {label}
    </div>
  );
}
