import { useEffect, useMemo, useState } from "preact/hooks";
import { ChevronLeft, ChevronRight } from "lucide-preact";
import { cn } from "@/shared/utils/cn";

/** Cuántos registros se muestran a la vez: un número fijo, o todos sin paginar. */
export type PageSize = number | "all";

/** Opciones del selector "mostrar" que va sobre la tabla. */
export const PAGE_SIZE_OPTIONS: number[] = [10, 25, 50, 100];

/**
 * Paginación en cliente de una lista ya filtrada.
 *
 * Por defecto se muestran **todos** los registros (`"all"`), como lo pidió el cliente;
 * el selector de arriba de la tabla deja activar la paginación cuando la lista es muy larga.
 *
 * `items` debe venir memoizado (`useMemo`): cuando cambia de identidad se vuelve
 * a la primera página, que es justo lo que se espera al aplicar otro filtro.
 */
export function usePagination<T>(items: T[], initialPageSize: PageSize = "all") {
  const [pageSize, setPageSize] = useState<PageSize>(initialPageSize);
  const [page, setPage] = useState(1);

  const pageCount = pageSize === "all" ? 1 : Math.max(1, Math.ceil(items.length / pageSize));
  // Si la lista se acortó, no dejamos la vista en una página que ya no existe.
  const current = Math.min(page, pageCount);

  useEffect(() => setPage(1), [items]);
  // Cambiar el tamaño de página reinicia la vista: si no, se quedaría en una página lejana.
  useEffect(() => setPage(1), [pageSize]);

  const slice = useMemo(
    () => (pageSize === "all" ? items : items.slice((current - 1) * pageSize, current * pageSize)),
    [items, current, pageSize],
  );

  return { page: current, setPage, pageCount, slice, total: items.length, pageSize, setPageSize };
}

interface PageSizeBarProps {
  /** Tamaño actual, de `usePagination`. */
  pageSize: PageSize;
  onPageSize: (size: PageSize) => void;
  /** Total de elementos de la lista ya filtrada. */
  total: number;
  /** Nombre de lo que se lista ("42 productos"). */
  label?: string;
  /** Paddings chicos, para paneles angostos como el catálogo de un modal. */
  dense?: boolean;
  class?: string;
}

const sizeSelect =
  "h-7 cursor-pointer rounded-md border border-border bg-panel-2 px-1.5 text-xs text-muted " +
  "transition-colors hover:bg-hover hover:text-fg focus:border-accent focus:outline-none";

/**
 * Barra superior de una tabla: cuántos registros hay y el selector para mostrarlos
 * todos (por defecto) o paginarlos. Los controles de página van abajo, en `Pagination`.
 */
export function PageSizeBar({
  pageSize,
  onPageSize,
  total,
  label = "registros",
  dense,
  class: className,
}: PageSizeBarProps) {
  if (total === 0) return null;

  return (
    <div
      class={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b border-border text-xs text-faint",
        dense ? "px-3 py-2" : "px-6 py-2.5",
        className,
      )}
    >
      <span class="tabular-nums">
        {total} {label}
      </span>
      <select
        aria-label="Registros por página"
        title="Registros por página"
        value={pageSize === "all" ? "all" : String(pageSize)}
        onChange={(e) => {
          const v = (e.target as HTMLSelectElement).value;
          onPageSize(v === "all" ? "all" : Number(v));
        }}
        class={sizeSelect}
      >
        <option value="all">Mostrar todos</option>
        {PAGE_SIZE_OPTIONS.map((n) => (
          <option key={n} value={String(n)}>
            {n} por página
          </option>
        ))}
      </select>
    </div>
  );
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
  pageSize: PageSize;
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
  // Sin paginar (o sin datos) no hay nada que mostrar: el total va en la barra de arriba.
  if (total === 0 || pageSize === "all") return null;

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
