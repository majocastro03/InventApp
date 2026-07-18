import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { categories, products, supplierCategories, type Category, type NewCategory } from "@/shared/db/schema";

export function listCategories(): Promise<Category[]> {
  return db.select().from(categories).orderBy(asc(categories.name));
}

export async function createCategory(data: NewCategory): Promise<Category> {
  const [row] = await db.insert(categories).values(data).returning();
  return row;
}

export async function updateCategory(id: number, data: Partial<NewCategory>): Promise<Category> {
  const [row] = await db.update(categories).set(data).where(eq(categories.id, id)).returning();
  return row;
}

export async function countProductsInCategory(id: number): Promise<number> {
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, id));
  return rows.length;
}

export async function deleteCategory(id: number): Promise<void> {
  await db.delete(supplierCategories).where(eq(supplierCategories.categoryId, id));
  await db.delete(categories).where(eq(categories.id, id));
}
