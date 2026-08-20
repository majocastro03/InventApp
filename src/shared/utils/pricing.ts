/**
 * Cálculo del precio de venta a partir del costo y un porcentaje de ganancia.
 * Hay dos formas de leer ese porcentaje y dan resultados distintos:
 *
 * - **Margen** (`margin`): la utilidad es ese % **del precio de venta** → `costo / (1 - %)`.
 * - **Recargo** (`markup`): se suma ese % **al costo** → `costo * (1 + %)`.
 *
 * Ej. con costo $326.500 y 30 %: margen → $466.429; recargo → $424.450.
 * Cada producto y cada remanufacturado guarda con cuál de los dos se calculó
 * (`profitMode`), porque el porcentaje solo no dice cuál se usó.
 */
export type ProfitMode = "margin" | "markup";

export const PROFIT_MODE_LABEL: Record<ProfitMode, string> = {
  margin: "Margen de ganancia",
  markup: "Recargo sobre el costo",
};

/** Explicación corta de cada modo, para el hint del formulario. */
export const PROFIT_MODE_HINT: Record<ProfitMode, string> = {
  margin: "Utilidad sobre el precio de venta: costo ÷ (1 − %)",
  markup: "Se suma el % al costo: costo × (1 + %)",
};

/** Margen máximo admitido. Al 100 % el precio se iría a infinito. */
export const MAX_MARGIN_PERCENT = 99;

/** Porcentaje máximo permitido según el modo. */
export function maxProfitPercent(mode: ProfitMode): number | null {
  return mode === "margin" ? MAX_MARGIN_PERCENT : null;
}

/** Múltiplos de redondeo ofrecidos en el formulario (COP). */
export const ROUNDING_STEPS = [50, 100, 500, 1000] as const;

export interface RoundingConfig {
  active: boolean;
  /** Múltiplo en COP. */
  step: number;
}

export const DEFAULT_ROUNDING: RoundingConfig = { active: false, step: 50 };

/**
 * Redondea **hacia arriba** al múltiplo indicado, para que el redondeo nunca
 * deje el precio por debajo de la ganancia pedida. Ej. 466.428,57 → 466.450.
 */
export function roundUpTo(value: number, step: number): number {
  if (!(step > 0)) return Math.round(value);
  return Math.ceil(value / step) * step;
}

/**
 * Precio de venta para un costo y un porcentaje, según el modo, redondeado a pesos
 * (o al múltiplo de `rounding` si está activo).
 * Devuelve `null` si el costo no es positivo o el porcentaje está fuera de rango.
 */
export function priceFromProfit(
  cost: number,
  percent: number,
  mode: ProfitMode,
  rounding: RoundingConfig = DEFAULT_ROUNDING,
): number | null {
  if (!(cost > 0)) return null;
  if (!(percent >= 0)) return null;
  if (mode === "margin" && percent > MAX_MARGIN_PERCENT) return null;

  const raw = mode === "margin" ? cost / (1 - percent / 100) : cost * (1 + percent / 100);
  return rounding.active ? roundUpTo(raw, rounding.step) : Math.round(raw);
}

/**
 * Margen real sobre la venta a partir del costo y el precio final.
 * Devuelve `null` si no hay precio con el cual comparar.
 */
export function marginPercentFor(cost: number, price: number): number | null {
  if (!(price > 0)) return null;
  return ((price - cost) / price) * 100;
}

/**
 * Recargo real sobre el costo a partir del costo y el precio final.
 * Devuelve `null` si no hay costo con el cual comparar.
 */
export function markupPercentFor(cost: number, price: number): number | null {
  if (!(cost > 0)) return null;
  return ((price - cost) / cost) * 100;
}

/** Porcentaje real ya logrado por un precio, en la misma lectura que el modo elegido. */
export function profitPercentFor(cost: number, price: number, mode: ProfitMode): number | null {
  return mode === "margin" ? marginPercentFor(cost, price) : markupPercentFor(cost, price);
}

// --- Preferencia de redondeo -------------------------------------------------
// No es un dato del producto sino una comodidad de quien captura, así que se
// recuerda en el navegador y no en la base.

const ROUNDING_KEY = "inventapp.pricing.rounding";

export function loadRoundingPref(): RoundingConfig {
  try {
    const raw = localStorage.getItem(ROUNDING_KEY);
    if (!raw) return DEFAULT_ROUNDING;
    const parsed = JSON.parse(raw) as Partial<RoundingConfig>;
    const step = Number(parsed.step);
    return {
      active: parsed.active === true,
      step: ROUNDING_STEPS.includes(step as (typeof ROUNDING_STEPS)[number]) ? step : DEFAULT_ROUNDING.step,
    };
  } catch {
    return DEFAULT_ROUNDING;
  }
}

export function saveRoundingPref(config: RoundingConfig): void {
  try {
    localStorage.setItem(ROUNDING_KEY, JSON.stringify(config));
  } catch {
    // Sin almacenamiento disponible: la preferencia simplemente no se recuerda.
  }
}
