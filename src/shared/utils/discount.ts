/** Descuento por porcentaje del precio o por monto fijo en COP. */
export type DiscountType = "percent" | "amount";

export interface DiscountConfig {
  /** Si el descuento está activo. Si es false, no se aplica nada. */
  active: boolean;
  type: DiscountType;
  /** Valor porcentual (0–100), usado cuando type === "percent". */
  percent: number;
  /** Monto fijo en COP, usado cuando type === "amount". */
  fixed: number;
}

/** Monto en COP que descuenta esta configuración sobre un precio base. Nunca supera el precio. */
export function discountAmountFor(basePrice: number, d: DiscountConfig): number {
  if (!d.active || basePrice <= 0) return 0;
  const raw =
    d.type === "percent"
      ? (basePrice * Math.min(100, Math.max(0, d.percent || 0))) / 100
      : Math.max(0, d.fixed || 0);
  return Math.min(basePrice, Math.round(raw));
}

/** Precio final tras aplicar el descuento (nunca negativo). */
export function finalPriceFor(basePrice: number, d: DiscountConfig): number {
  return Math.max(0, basePrice - discountAmountFor(basePrice, d));
}

/**
 * True si el descuento activo deja el precio de venta por debajo del costo.
 * Solo evalúa cuando hay un precio base > 0 (un borrador sin precio no se bloquea).
 */
export function discountBelowCost(basePrice: number, cost: number, d: DiscountConfig): boolean {
  if (basePrice <= 0) return false;
  return finalPriceFor(basePrice, d) < cost;
}
