import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Check, ChevronDown, Search } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

export interface SelectOption {
  id: number;
  label: string;
  /** Si es true, se muestra en la lista pero no se puede elegir. */
  disabled?: boolean;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  noResultsLabel?: string;
  /** Si se define, muestra una opción para "ninguno" (valor null) al inicio de la lista. */
  clearLabel?: string;
}

/**
 * Selector de una sola opción con buscador. Muestra la opción elegida y, al abrir,
 * un input para filtrar. Pensado para listas largas (p. ej. productos) donde un
 * <select> nativo con muchas opciones no escala.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Seleccionar...",
  searchPlaceholder = "Buscar...",
  emptyLabel = "Sin opciones disponibles",
  noResultsLabel = "No hay coincidencias",
  clearLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Cerrar al hacer clic fuera del componente.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Enfocar el buscador al abrir.
  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const selected = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? options.filter((o) => o.label.toLowerCase().includes(term)) : options;
  }, [options, query]);

  const pick = (id: number | null) => {
    onChange(id);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} class="flex flex-col gap-2">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        class={cn(
          "flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border bg-panel-2 px-3 text-sm transition-colors",
          open ? "border-accent ring-1 ring-accent/40" : "border-border",
        )}
      >
        <span class={cn("flex-1 truncate", selected ? "text-fg" : "text-faint")}>
          {selected ? selected.label : clearLabel ?? placeholder}
        </span>
        <ChevronDown size={16} class={cn("shrink-0 text-faint transition-transform", open && "rotate-180")} />
      </div>

      {open ? (
        <div class="rounded-lg border border-border bg-panel">
          <div class="flex items-center gap-2 border-b border-border-soft px-3 py-2">
            <Search size={14} class="shrink-0 text-faint" />
            <input
              ref={searchRef}
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
              placeholder={searchPlaceholder}
              class="w-full bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
            />
          </div>
          <div class="max-h-52 overflow-y-auto py-1">
            {clearLabel && !query.trim() ? (
              <button
                type="button"
                onClick={() => pick(null)}
                class={cn(
                  "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm transition-colors hover:bg-hover",
                  value === null ? "font-medium text-accent" : "text-faint",
                )}
              >
                <span class="truncate">{clearLabel}</span>
                {value === null ? <Check size={14} class="shrink-0" /> : null}
              </button>
            ) : null}
            {options.length === 0 ? (
              clearLabel ? null : <p class="px-3 py-3 text-center text-xs text-faint">{emptyLabel}</p>
            ) : filtered.length === 0 ? (
              <p class="px-3 py-3 text-center text-xs text-faint">{noResultsLabel}</p>
            ) : (
              filtered.map((o) => {
                const isSel = o.id === value;
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={o.disabled}
                    onClick={() => pick(o.id)}
                    class={cn(
                      "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm transition-colors",
                      o.disabled
                        ? "cursor-not-allowed text-faint/60"
                        : isSel
                          ? "font-medium text-accent hover:bg-hover"
                          : "text-fg hover:bg-hover",
                    )}
                  >
                    <span class="truncate">{o.label}</span>
                    {isSel && !o.disabled ? <Check size={14} class="shrink-0" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
