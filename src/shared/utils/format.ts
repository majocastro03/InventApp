const currencyFmt = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const numberFmt = new Intl.NumberFormat("es-CO");

export function formatCurrency(value: number | null | undefined): string {
  return currencyFmt.format(Number(value ?? 0));
}

/** Compact COP for stat cards, e.g. $11,2M / $850k. */
export function formatCurrencyCompact(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000)}k`;
  return formatCurrency(n);
}

export function formatNumber(value: number | null | undefined): string {
  return numberFmt.format(Number(value ?? 0));
}

/** True si la cadena ya trae zona horaria ("Z" o un desfase ±HH:MM). */
const hasTimezone = (value: string): boolean => /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);

/**
 * Convierte a `Date` una fecha guardada en la base o generada en la app.
 *
 * SQLite escribe `CURRENT_TIMESTAMP` como "YYYY-MM-DD HH:MM:SS" **en UTC** y sin marca
 * de zona; si se parsea tal cual, el navegador la toma como hora local y el registro
 * queda corrido (en Colombia, +5 h). Por eso aquí se marca explícitamente como UTC.
 * Las fechas de solo día ("YYYY-MM-DD") sí son locales: no se les aplica desfase.
 */
export function parseAppDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw) return null;
  const normalized =
    raw.length <= 10 ? `${raw}T00:00:00` : hasTimezone(raw) ? raw.replace(" ", "T") : `${raw.replace(" ", "T")}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Día local ("YYYY-MM-DD") de una fecha de la base, para filtrar y agrupar por fecha. */
export function localDay(value: string | null | undefined): string {
  const d = parseAppDate(value);
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso: string | null | undefined): string {
  const d = parseAppDate(iso);
  if (!d) return "—";
  return d.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "2-digit" });
}

export function formatDateTime(iso: string | null | undefined): string {
  const d = parseAppDate(iso);
  if (!d) return "—";
  return d.toLocaleString("es-CO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Día de hoy en hora local (no UTC: si no, después de las 7 p. m. ya contaría el día siguiente). */
export function todayISO(): string {
  return localDay(new Date().toISOString());
}
