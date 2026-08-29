import type { ComponentChildren } from "preact";
import { useMemo, useRef, useState } from "preact/hooks";
import { Check, ChevronDown, Search } from "lucide-preact";
import { cn } from "@/shared/utils/cn";
import { matchesTerms, searchTerms } from "@/shared/utils/search";
import { DropdownPanel } from "./DropdownPanel";

/** Id de una opción: numérico para entidades de la base, de texto para valores libres (estantes). */
export type SelectOptionId = string | number;

export interface SelectOption {
  id: SelectOptionId;
  label: string;
  /** Texto secundario (p. ej. la descripción del producto): se muestra atenuado y también se busca. */
  sublabel?: string | null;
  /** Si es true, se muestra en la lista pero no se puede elegir. */
  disabled?: boolean;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: SelectOptionId | null;
  onChange: (id: SelectOptionId | null) => void;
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
interface SearchableFieldProps extends SearchableSelectProps {
  label?: ComponentChildren;
  hint?: ComponentChildren;
  required?: boolean;
  class?: string;
}

/**
 * `SearchableSelect` con etiqueta, para usarlo donde iría un `Field`.
 *
 * La etiqueta va como `<span>` y no como `<label>` a propósito: el buscador es
 * interactivo y un `<label>` reenviaría los clics, abriendo y cerrando la lista.
 */
export function SearchableField({ label, hint, required, class: className, ...rest }: SearchableFieldProps) {
  return (
    <div class={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <span class="text-xs font-medium text-muted">
          {label}
          {required ? <span class="text-red-400"> *</span> : null}
        </span>
      ) : null}
      <SearchableSelect {...rest} />
      {hint ? <span class="text-xs text-faint">{hint}</span> : null}
    </div>
  );
}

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
  const triggerRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const selected = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);

  const filtered = useMemo(() => {
    const terms = searchTerms(query);
    return terms.length ? options.filter((o) => matchesTerms(terms, o.label, o.sublabel)) : options;
  }, [options, query]);

  const pick = (id: SelectOptionId | null) => {
    onChange(id);
    close();
  };

  return (
    <div class="w-full">
      <div
        ref={triggerRef}
        role="button"
        tabIndex={0}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open) close();
            else setOpen(true);
          }
        }}
        class={cn(
          "flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border bg-panel-2 px-3 text-sm transition-colors",
          open ? "border-accent ring-1 ring-accent/40" : "border-border",
        )}
      >
        <span class={cn("flex-1 truncate", selected ? "text-fg" : "text-faint")}>
          {selected ? selected.label : clearLabel ?? placeholder}
          {selected?.sublabel ? <span class="text-faint"> · {selected.sublabel}</span> : null}
        </span>
        <ChevronDown size={16} class={cn("shrink-0 text-faint transition-transform", open && "rotate-180")} />
      </div>

      <DropdownPanel anchorRef={triggerRef} open={open} onClose={close}>
        <div class="flex shrink-0 items-center gap-2 border-b border-border-soft px-3 py-2">
          <Search size={14} class="shrink-0 text-faint" />
          <input
            autofocus
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            placeholder={searchPlaceholder}
            class="w-full bg-transparent text-sm text-fg placeholder:text-faint focus:outline-none"
          />
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto py-1">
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
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{o.label}</span>
                    {o.sublabel ? (
                      <span class="block truncate text-[11px] font-normal text-faint">{o.sublabel}</span>
                    ) : null}
                  </span>
                  {isSel && !o.disabled ? <Check size={14} class="shrink-0" /> : null}
                </button>
              );
            })
          )}
        </div>
      </DropdownPanel>
    </div>
  );
}
