import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { suppliers, supplierCategories, products, type Supplier, type NewSupplier } from "@/shared/db/schema";

export function listSuppliers(): Promise<Supplier[]> {
  return db.select().from(suppliers).orderBy(asc(suppliers.name));
}

export async function createSupplier(data: NewSupplier): Promise<Supplier> {
  const [row] = await db.insert(suppliers).values(data).returning();
  return row;
}

export async function updateSupplier(id: number, data: Partial<NewSupplier>): Promise<Supplier> {
  const [row] = await db.update(suppliers).set(data).where(eq(suppliers.id, id)).returning();
  return row;
}

export async function countProductsForSupplier(id: number): Promise<number> {
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.supplierId, id));
  return rows.length;
}

export async function deleteSupplier(id: number): Promise<void> {
  await db.delete(supplierCategories).where(eq(supplierCategories.supplierId, id));
  await db.delete(suppliers).where(eq(suppliers.id, id));
}

// ─────────────────────────────────── Relación proveedor ↔ categorías ──

/** Todas las relaciones proveedor-categoría (para armar el mapa en la página). */
export function listSupplierCategories(): Promise<{ supplierId: number; categoryId: number }[]> {
  return db
    .select({ supplierId: supplierCategories.supplierId, categoryId: supplierCategories.categoryId })
    .from(supplierCategories);
}

/** IDs de las categorías que vende un proveedor. */
export async function getSupplierCategoryIds(supplierId: number): Promise<number[]> {
  const rows = await db
    .select({ categoryId: supplierCategories.categoryId })
    .from(supplierCategories)
    .where(eq(supplierCategories.supplierId, supplierId));
  return rows.map((r) => r.categoryId);
}

/** Reemplaza el conjunto de categorías de un proveedor. */
export async function setSupplierCategories(supplierId: number, categoryIds: number[]): Promise<void> {
  await db.delete(supplierCategories).where(eq(supplierCategories.supplierId, supplierId));
  for (const categoryId of categoryIds) {
    await db.insert(supplierCategories).values({ supplierId, categoryId });
  }
}
