import type { InventoryMovement, MovementType } from "@/shared/db/schema";
import type { DiscountType } from "@/shared/utils/discount";

export interface MovementView extends InventoryMovement {
  productName: string;
  /** Descripción del producto, para identificar bien la pieza en el historial y el recibo. */
  productDescription: string | null;
}

/** Cómo se aplica el descuento en una línea de venta. */
export type MovementDiscountMode = "none" | "product" | "manual";

/** Movimiento de stock sin precio de venta: entrada o ajuste. */
export interface CreateMovementInput {
  productId: number;
  type: Exclude<MovementType, "out">;
  /** entrada: unidades a ingresar; ajuste: nuevo total contado. */
  amount: number;
  note?: string | null;
}

/** Un producto dentro de la venta (una salida de stock). */
export interface SaleLineInput {
  productId: number;
  /** Unidades a vender (positivas). */
  quantity: number;
  discountMode: MovementDiscountMode;
  /** Solo cuando discountMode === "manual". */
  manualDiscountType?: DiscountType;
  manualDiscountValue?: number;
}

export interface CreateSaleInput {
  lines: SaleLineInput[];
  /** Nota común a todas las salidas de la venta. */
  note?: string | null;
}

/** Detalle de venta calculado para un producto (para el recibo). */
export interface SaleInfo {
  unitPrice: number;
  discountType: DiscountType | null;
  discountValue: number;
  finalUnitPrice: number;
  quantity: number;
  saleTotal: number;
}

/** Resultado de registrar una venta: una línea por producto, más los totales. */
export interface SaleResult {
  /** Id de la cabecera creada en `sales`. */
  saleId: number;
  lines: { productId: number; sale: SaleInfo }[];
  /** Suma de los totales sin descuento. */
  subtotal: number;
  discountTotal: number;
  total: number;
}

/** Una línea impresa en el recibo de venta. */
export interface ReceiptItem {
  name: string;
  /** Descripción del producto; se imprime bajo el nombre cuando existe. */
  description: string | null;
  /** Símbolo corto de la unidad (u, m, kg…). */
  unit: string;
  sale: SaleInfo;
}

export interface WeeklyPoint {
  label: string;
  value: number;
}
