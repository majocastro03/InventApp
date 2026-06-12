import type { ComponentChildren } from "preact";
import { Search, X } from "lucide-preact";
import { Input } from "@/shared/components/ui/Field";
import { Card } from "@/shared/components/ui/Card";
import { cn } from "@/shared/utils/cn";

interface SearchInputProps {
  value: string;
  onInput: (e: Event) => void;
  placeholder?: string;
  class?: string;
}

/** Text input with a leading search icon — the standard look across modules. */
export function SearchInput({ value, onInput, placeholder, class: className }: SearchInputProps) {
  return (
    <div class={cn("relative", className)}>
      <Search size={16} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
      <Input class="pl-9" placeholder={placeholder} value={value} onInput={onInput} />
    </div>
  );
}

interface FilterBarProps {
  /** Filter controls. Provide your own grid/flex layout. */
  children: ComponentChildren;
  /** Whether any filter is currently applied (shows the "Limpiar" button). */
  active?: boolean;
  onClear?: () => void;
  shown?: number;
  total?: number;
}

/** Card wrapper for a module's filter controls, with a results count and a clear button. */
export function FilterBar({ children, active, onClear, shown, total }: FilterBarProps) {
  const showFooter = active || (shown != null && total != null);
  return (
    <Card class="p-4">
      <div class="flex flex-col gap-3">
        {children}
        {showFooter ? (
          <div class="flex items-center justify-between text-xs text-faint">
            <span>{shown != null && total != null ? `Mostrando ${shown} de ${total}` : ""}</span>
            {active && onClear ? (
              <button
                type="button"
                onClick={onClear}
                class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-muted transition-colors hover:bg-subtle hover:text-fg"
              >
                <X size={13} />
                Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
