import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { suppliers, products, type Supplier, type NewSupplier } from "@/shared/db/schema";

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
  await db.delete(suppliers).where(eq(suppliers.id, id));
}
