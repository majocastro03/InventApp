import { useMemo, useState } from "preact/hooks";
import { Badge, type BadgeTone } from "@/shared/components/ui/Badge";
import { PageSizeBar, Pagination, usePagination } from "@/shared/components/ui/Pagination";
import { cn } from "@/shared/utils/cn";
import type { AnalyzedRow, RowStatus } from "../types";

const STATUS_META: Record<RowStatus, { tone: BadgeTone; label: string }> = {
  new: { tone: "success", label: "Nuevo" },
  duplicate: { tone: "warning", label: "Duplicado" },
  error: { tone: "danger", label: "Error" },
};

/** Estado seleccionado en el filtro: uno concreto, las omitidas (duplicadas + con error) o todas. */
type Filter = "all" | "skipped" | RowStatus;

/** Fondo de la fila: lo que no se va a importar se distingue de un vistazo. */
const rowTint: Record<RowStatus, string> = {
  new: "",
  duplicate: "bg-amber-500/5",
  error: "bg-red-500/5",
};

const dotTone: Record<Filter, string> = {
  all: "",
  new: "bg-emerald-400",
  duplicate: "bg-amber-400",
  error: "bg-red-400",
  skipped: "bg-amber-400",
};

interface ImportPreviewTableProps {
  rows: AnalyzedRow[];
  /** Encabezados de las columnas de datos (los del importador). */
  previewColumns: string[];
  /** Filas por página. */
  pageSize?: number;
}

/**
 * Vista previa de una importación: permite filtrar por estado y recorrer TODAS
 * las filas del archivo (antes solo se veían las primeras N).
 */
export function ImportPreviewTable({ rows, previewColumns, pageSize: initialPageSize = 15 }: ImportPreviewTableProps) {
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    let nuevas = 0;
    let duplicadas = 0;
    let conError = 0;
    for (const r of rows) {
      if (r.status === "new") nuevas++;
      else if (r.status === "duplicate") duplicadas++;
      else conError++;
    }
    return { nuevas, duplicadas, conError, omitidas: duplicadas + conError };
  }, [rows]);

  const filtered = useMemo(() => {
    if (filter === "all") return rows;
    if (filter === "skipped") return rows.filter((r) => r.status !== "new");
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  // La vista previa arranca paginada: un archivo importado puede traer miles de filas.
  const { page, setPage, pageCount, slice, pageSize, setPageSize } = usePagination(filtered, initialPageSize);

  const chips: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "Todas", count: rows.length },
    { value: "new", label: "Nuevas", count: counts.nuevas },
    { value: "duplicate", label: "Duplicadas", count: counts.duplicadas },
    { value: "error", label: "Con error", count: counts.conError },
    { value: "skipped", label: "No se importarán", count: counts.omitidas },
  ];

  return (
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        {chips.map((c) => {
          const disabled = c.count === 0 && c.value !== "all";
          const active = filter === c.value;
          return (
            <button
              key={c.value}
              type="button"
              disabled={disabled}
              onClick={() => setFilter(c.value)}
              class={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                "disabled:cursor-not-allowed disabled:opacity-40",
                active
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-border bg-panel-2 text-muted hover:text-fg",
              )}
            >
              {dotTone[c.value] ? (
                <span class={cn("h-1.5 w-1.5 rounded-full", dotTone[c.value])} />
              ) : null}
              {c.label}
              <span class="tabular-nums">({c.count})</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p class="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
          No hay filas con ese estado.
        </p>
      ) : (
        <>
          <PageSizeBar
            pageSize={pageSize}
            onPageSize={setPageSize}
            total={filtered.length}
            label="filas"
            dense
          />
          <div class="overflow-x-auto rounded-lg border border-border-soft">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs uppercase tracking-wide text-faint">
                  <th class="px-3 py-2 font-medium" title="Número de fila de datos, sin contar el encabezado">
                    #
                  </th>
                  {previewColumns.map((c) => (
                    <th key={c} class="px-3 py-2 font-medium">
                      {c}
                    </th>
                  ))}
                  <th class="px-3 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {slice.map((r) => {
                  const meta = STATUS_META[r.status];
                  return (
                    <tr key={r.rowNumber} class={cn("border-b border-border-soft last:border-0", rowTint[r.status])}>
                      <td class="px-3 py-2 tabular-nums text-faint">{r.rowNumber}</td>
                      {r.display.map((d, idx) => (
                        <td key={idx} class="px-3 py-2 text-fg">
                          {d}
                        </td>
                      ))}
                      <td class="px-3 py-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {r.message ? <div class="mt-0.5 text-xs text-faint">{r.message}</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            pageCount={pageCount}
            total={filtered.length}
            pageSize={pageSize}
            onPage={setPage}
            label="filas"
          />
        </>
      )}
    </div>
  );
}
