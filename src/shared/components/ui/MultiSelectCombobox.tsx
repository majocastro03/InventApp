import { useMemo, useRef, useState } from "preact/hooks";
import { Check, ChevronDown, Search, X } from "lucide-preact";
import { cn } from "@/shared/utils/cn";
import { matchesTerms, searchTerms } from "@/shared/utils/search";
import { DropdownPanel } from "./DropdownPanel";

export interface ComboOption {
  id: number;
  label: string;
}

interface MultiSelectComboboxProps {
  options: ComboOption[];
  selected: number[];
  onChange: (ids: number[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  noResultsLabel?: string;
}

/**
 * Selector múltiple con buscador. Muestra lo seleccionado como chips y, al abrir,
 * un input para filtrar las opciones. Pensado para listas largas (p. ej. categorías)
 * donde mostrarlas todas de golpe no escala.
 */
export function MultiSelectCombobox({
  options,
  selected,
  onChange,
  placeholder = "Seleccionar...",
  searchPlaceholder = "Buscar...",
  emptyLabel = "Sin opciones disponibles",
  noResultsLabel = "No hay coincidencias",
}: MultiSelectComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const labelById = useMemo(() => new Map(options.map((o) => [o.id, o.label])), [options]);

  const filtered = useMemo(() => {
    const terms = searchTerms(query);
    return terms.length ? options.filter((o) => matchesTerms(terms, o.label)) : options;
  }, [options, query]);

  const selectedOptions = useMemo(
    () =>
      selected
        .map((id) => ({ id, label: labelById.get(id) }))
        .filter((o): o is ComboOption => o.label != null),
    [selected, labelById],
  );

  const toggle = (id: number) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const remove = (id: number) => onChange(selected.filter((x) => x !== id));

  return (
    <div class="w-full">
      {/* Disparador con chips de lo seleccionado */}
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
          "flex min-h-10 w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg border bg-panel-2 px-2 py-1.5 text-sm transition-colors",
          open ? "border-accent ring-1 ring-accent/40" : "border-border",
        )}
      >
        {selectedOptions.length === 0 ? (
          <span class="px-1 text-faint">{placeholder}</span>
        ) : (
          selectedOptions.map((o) => (
            <span
              key={o.id}
              class="inline-flex items-center gap-1 rounded-md border border-accent bg-accent/15 py-0.5 pl-2 pr-1 text-xs font-medium text-accent"
            >
              {o.label}
              <button
                type="button"
                aria-label={`Quitar ${o.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  remove(o.id);
                }}
                class="rounded-sm p-0.5 hover:bg-accent/20"
              >
                <X size={12} />
              </button>
            </span>
          ))
        )}
        <ChevronDown
          size={16}
          class={cn("ml-auto shrink-0 text-faint transition-transform", open && "rotate-180")}
        />
      </div>

      {/* Panel: buscador + lista filtrable */}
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
          {options.length === 0 ? (
            <p class="px-3 py-3 text-center text-xs text-faint">{emptyLabel}</p>
          ) : filtered.length === 0 ? (
            <p class="px-3 py-3 text-center text-xs text-faint">{noResultsLabel}</p>
          ) : (
            filtered.map((o) => {
              const isSel = selected.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => toggle(o.id)}
                  class={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm transition-colors hover:bg-hover",
                    isSel ? "font-medium text-accent" : "text-fg",
                  )}
                >
                  <span>{o.label}</span>
                  {isSel ? <Check size={14} class="shrink-0" /> : null}
                </button>
              );
            })
          )}
        </div>
      </DropdownPanel>
    </div>
  );
}
