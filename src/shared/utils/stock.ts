export type StockStatus = "normal" | "low" | "critical";

export function stockStatus(quantity: number, minStock: number): StockStatus {
  if (quantity > minStock) return "normal";
  if (quantity <= Math.floor(minStock * 0.25)) return "critical";
  return "low";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  normal: "Normal",
  low: "Bajo",
  critical: "Crítico",
};

/** Tone used by the Badge component. */
export const stockStatusTone: Record<StockStatus, "success" | "warning" | "danger"> = {
  normal: "success",
  low: "warning",
  critical: "danger",
};
