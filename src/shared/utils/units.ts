/** Unidades de medida disponibles para los productos. */
export type ProductUnit =
  | "unidad"
  | "metros"
  | "centimetros"
  | "kilogramos"
  | "gramos"
  | "litros";

export const PRODUCT_UNITS: ProductUnit[] = [
  "unidad",
  "metros",
  "centimetros",
  "kilogramos",
  "gramos",
  "litros",
];

/** Etiqueta larga para selects y formularios. */
export const unitLabel: Record<ProductUnit, string> = {
  unidad: "Unidad",
  metros: "Metros",
  centimetros: "Centímetros",
  kilogramos: "Kilogramos",
  gramos: "Gramos",
  litros: "Litros",
};

/** Símbolo corto para mostrar junto a la cantidad en tablas. */
export const unitShort: Record<ProductUnit, string> = {
  unidad: "u",
  metros: "m",
  centimetros: "cm",
  kilogramos: "kg",
  gramos: "g",
  litros: "L",
};

/** Normaliza un valor de la BD a una unidad conocida (por defecto "unidad"). */
export function toUnit(value: string | null | undefined): ProductUnit {
  return value && (PRODUCT_UNITS as string[]).includes(value) ? (value as ProductUnit) : "unidad";
}
