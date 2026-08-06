import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { X } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  footer?: ComponentChildren;
  size?: "sm" | "md" | "lg" | "xl";
  children?: ComponentChildren;
}

const sizes = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  /** Para pantallas a dos columnas (p. ej. el modal de venta). */
  xl: "max-w-6xl",
};

export function Modal({ open, onClose, title, subtitle, footer, size = "md", children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 py-10 backdrop-blur-sm">
      <div
        class="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        class={cn(
          "relative z-10 w-full rounded-2xl border border-border bg-panel shadow-2xl",
          sizes[size],
        )}
        role="dialog"
        aria-modal="true"
      >
        <div class="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div>
            <h2 class="text-lg font-semibold text-fg">{title}</h2>
            {subtitle ? <p class="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
          </div>
          <button
            class="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-fg"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>
        <div class="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <div class="flex items-center justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
