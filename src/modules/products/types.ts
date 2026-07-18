import type { Product } from "@/shared/db/schema";
import type { StockStatus } from "@/shared/utils/stock";
import type { DiscountConfig } from "@/shared/utils/discount";

export interface ProductView extends Product {
  categoryName: string | null;
  brandName: string | null;
  supplierName: string | null;
  status: StockStatus;
  /** Valor del descuento en COP (0 si está inactivo). */
  discountAmount: number;
  /** Precio de venta final tras aplicar el descuento. */
  finalPrice: number;
}

/** Configuración de descuento de un producto a partir de sus columnas. */
export function productDiscount(p: {
  discountActive: boolean;
  discountType: DiscountConfig["type"];
  discountPercent: number;
  discountFixed: number;
}): DiscountConfig {
  return { active: p.discountActive, type: p.discountType, percent: p.discountPercent, fixed: p.discountFixed };
}

export interface InventoryStats {
  totalProducts: number;
  /** Productos en estado "Bajo" (por debajo del mínimo, aún no críticos). */
  lowStockCount: number;
  /** Productos en estado "Crítico" (≤ 25% del mínimo). */
  criticalCount: number;
  inventoryValue: number;
  totalCost: number;
}

