import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { brands, products, type Brand, type NewBrand } from "@/shared/db/schema";

export function listBrands(): Promise<Brand[]> {
  return db.select().from(brands).orderBy(asc(brands.name));
}

export async function createBrand(data: NewBrand): Promise<Brand> {
  const [row] = await db.insert(brands).values(data).returning();
  return row;
}

export async function updateBrand(id: number, data: Partial<NewBrand>): Promise<Brand> {
  const [row] = await db.update(brands).set(data).where(eq(brands.id, id)).returning();
  return row;
}

export async function countProductsInBrand(id: number): Promise<number> {
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.brandId, id));
  return rows.length;
}

export async function deleteBrand(id: number): Promise<void> {
  await db.delete(brands).where(eq(brands.id, id));
}
