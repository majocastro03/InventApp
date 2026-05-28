import type { InventoryMovement, MovementType } from "@/shared/db/schema";

export interface MovementView extends InventoryMovement {
  productName: string;
}

export interface CreateMovementInput {
  productId: number;
  type: MovementType;
  /** entrada/salida: unidades positivas; ajuste: nuevo total contado. */
  amount: number;
  note?: string | null;
}

export interface WeeklyPoint {
  label: string;
  value: number;
}
