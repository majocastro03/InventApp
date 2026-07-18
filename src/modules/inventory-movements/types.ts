import type { InventoryMovement, MovementType } from "@/shared/db/schema";
import type { DiscountType } from "@/shared/utils/discount";

export interface MovementView extends InventoryMovement {
  productName: string;
}

/** Cómo se aplica el descuento en una salida. */
export type MovementDiscountMode = "none" | "product" | "manual";

export interface CreateMovementInput {
  productId: number;
  type: MovementType;
  /** entrada/salida: unidades positivas; ajuste: nuevo total contado. */
  amount: number;
  note?: string | null;
  /** Solo salidas: descuento a aplicar sobre el precio de venta. */
  discountMode?: MovementDiscountMode;
  /** Solo cuando discountMode === "manual". */
  manualDiscountType?: DiscountType;
  manualDiscountValue?: number;
}

/** Detalle de venta calculado al registrar una salida (para el recibo). */
export interface SaleInfo {
  unitPrice: number;
  discountType: DiscountType | null;
  discountValue: number;
  finalUnitPrice: number;
  quantity: number;
  saleTotal: number;
}

export interface WeeklyPoint {
  label: string;
  value: number;
}
