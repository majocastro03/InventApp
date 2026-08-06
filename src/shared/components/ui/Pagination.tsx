import { useEffect, useMemo, useState } from "preact/hooks";
import { ChevronLeft, ChevronRight } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

/**
 * Paginación en cliente de una lista ya filtrada.
 *
 * `items` debe venir memoizado (`useMemo`): cuando cambia de identidad se vuelve
 * a la primera página, que es justo lo que se espera al aplicar otro filtro.
 */
export function usePagination<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(1);

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  // Si la lista se acortó, no dejamos la vista en una página que ya no existe.
  const current = Math.min(page, pageCount);

  useEffect(() => setPage(1), [items]);

  const slice = useMemo(
    () => items.slice((current - 1) * pageSize, current * pageSize),
    [items, current, pageSize],
  );

  return { page: current, setPage, pageCount, slice, total: items.length, pageSize };
}

/** Números de página a mostrar, con “…” cuando hay muchas. */
function pageItems(page: number, pageCount: number): (number | "gap")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const items: (number | "gap")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) items.push("gap");
  for (let i = start; i <= end; i++) items.push(i);
  if (end < pageCount - 1) items.push("gap");
  items.push(pageCount);
  return items;
}

interface PaginationProps {
  /** Página actual (empieza en 1). */
  page: number;
  pageCount: number;
  /** Total de elementos de la lista paginada. */
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  /** Nombre de lo que se lista, para el resumen ("… de 42 productos"). */
  label?: string;
  /** Solo flechas y "3 / 6": para espacios angostos como un panel de modal. */
  compact?: boolean;
  class?: string;
}

const navButton =
  "inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-border px-1.5 " +
  "text-muted transition-colors hover:bg-hover hover:text-fg " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted";

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
  label = "registros",
  compact,
  class: className,
}: PaginationProps) {
  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div class={cn("flex flex-wrap items-center justify-between gap-2 text-xs text-faint", className)}>
      <span class="tabular-nums">
        {from}–{to} de {total} {label}
      </span>

      {pageCount > 1 ? (
        <div class="flex items-center gap-1">
          <button
            type="button"
            class={navButton}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            aria-label="Página anterior"
            title="Página anterior"
          >
            <ChevronLeft size={14} />
          </button>

          {compact ? (
            <span class="px-1.5 tabular-nums text-muted">
              {page} / {pageCount}
            </span>
          ) : (
            pageItems(page, pageCount).map((item, i) =>
              item === "gap" ? (
                <span key={`gap-${i}`} class="px-1 text-faint">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onPage(item)}
                  aria-current={item === page ? "page" : undefined}
                  class={cn(
                    "inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 font-medium tabular-nums transition-colors",
                    item === page
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-border text-muted hover:bg-hover hover:text-fg",
                  )}
                >
                  {item}
                </button>
              ),
            )
          )}

          <button
            type="button"
            class={navButton}
            disabled={page >= pageCount}
            onClick={() => onPage(page + 1)}
            aria-label="Página siguiente"
            title="Página siguiente"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
