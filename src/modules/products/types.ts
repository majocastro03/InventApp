import type { Product } from "@/shared/db/schema";
import type { StockStatus } from "@/shared/utils/stock";

export interface ProductView extends Product {
  categoryName: string | null;
  brandName: string | null;
  supplierName: string | null;
  status: StockStatus;
}

export interface InventoryStats {
  totalProducts: number;
  lowStockCount: number;
  inventoryValue: number;
  totalCost: number;
}
