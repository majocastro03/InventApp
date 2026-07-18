import { eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { company, type Company, type NewCompany } from "@/shared/db/schema";

/** Datos de la empresa (fila única). null si aún no se han configurado. */
export async function getCompany(): Promise<Company | null> {
  const [row] = await db.select().from(company).limit(1);
  return row ?? null;
}

/** Crea o actualiza la fila única de datos de la empresa. */
export async function saveCompany(data: Omit<NewCompany, "id">): Promise<Company> {
  const [existing] = await db.select().from(company).limit(1);
  if (existing) {
    const [row] = await db.update(company).set(data).where(eq(company.id, existing.id)).returning();
    return row;
  }
  const [row] = await db.insert(company).values(data).returning();
  return row;
}
