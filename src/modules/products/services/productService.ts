import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { products, categories, brands, suppliers, inventoryMovements, type InventoryKind, type NewProduct } from "@/shared/db/schema";
import { stockStatus } from "@/shared/utils/stock";
import { discountAmountFor } from "@/shared/utils/discount";
import { productDiscount, type ProductView, type InventoryStats } from "../types";

/** Lista los productos; si se pasa `inventory` filtra por ese inventario. */
export async function listProducts(inventory?: InventoryKind): Promise<ProductView[]> {
  const [rows, cats, brs, sups] = await Promise.all([
    db.select().from(products).orderBy(asc(products.name)),
    db.select().from(categories),
    db.select().from(brands),
    db.select().from(suppliers),
  ]);
  const catMap = new Map(cats.map((c) => [c.id, c.name]));
  const brandMap = new Map(brs.map((b) => [b.id, b.name]));
  const supMap = new Map(sups.map((s) => [s.id, s.name]));

  const filtered = inventory ? rows.filter((r) => (r.inventory ?? "general") === inventory) : rows;

  return filtered.map((r) => {
    const discountAmount = discountAmountFor(r.price, productDiscount(r));
    const finalPrice = Math.max(0, r.price - discountAmount);
    return {
      ...r,
      categoryName: r.categoryId != null ? catMap.get(r.categoryId) ?? null : null,
      brandName: r.brandId != null ? brandMap.get(r.brandId) ?? null : null,
      supplierName: r.supplierId != null ? supMap.get(r.supplierId) ?? null : null,
      status: stockStatus(r.quantity, r.minStock),
      discountAmount,
      finalPrice,
    };
  });
}

export function computeStats(rows: ProductView[]): InventoryStats {
  return {
    totalProducts: rows.length,
    lowStockCount: rows.filter((r) => r.status === "low").length,
    criticalCount: rows.filter((r) => r.status === "critical").length,
    inventoryValue: rows.reduce((sum, r) => sum + r.finalPrice * r.quantity, 0),
    totalCost: rows.reduce((sum, r) => sum + r.cost * r.quantity, 0),
  };
}

export async function createProduct(data: NewProduct): Promise<void> {
  const [row] = await db.insert(products).values(data).returning();
  if (!row.internalCode) {
    const code = `INV-${String(row.id).padStart(5, "0")}`;
    await db.update(products).set({ internalCode: code }).where(eq(products.id, row.id));
  }
}

export async function updateProduct(id: number, data: Partial<NewProduct>): Promise<void> {
  await db.update(products).set(data).where(eq(products.id, id));
}

export async function deleteProduct(id: number): Promise<void> {
  await db.delete(inventoryMovements).where(eq(inventoryMovements.productId, id));
  await db.delete(products).where(eq(products.id, id));
}
