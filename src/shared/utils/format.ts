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

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const value = iso.length <= 10 ? `${iso}T00:00:00` : iso;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "2-digit" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const value = iso.length <= 10 ? `${iso}T00:00:00` : iso.replace(" ", "T");
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-CO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
