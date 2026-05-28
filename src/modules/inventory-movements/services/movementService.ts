import { desc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { inventoryMovements, products } from "@/shared/db/schema";
import type { CreateMovementInput, MovementView, WeeklyPoint } from "../types";

export async function listMovements(): Promise<MovementView[]> {
  const [rows, prods] = await Promise.all([
    db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.id)),
    db.select({ id: products.id, name: products.name }).from(products),
  ]);
  const nameMap = new Map(prods.map((p) => [p.id, p.name]));
  return rows.map((r) => ({ ...r, productName: nameMap.get(r.productId) ?? "—" }));
}

export async function createMovement(input: CreateMovementInput): Promise<void> {
  const [product] = await db.select().from(products).where(eq(products.id, input.productId));
  if (!product) throw new Error("Producto no encontrado");

  let delta: number;
  let resulting: number;

  if (input.type === "in") {
    delta = Math.abs(Math.round(input.amount));
    resulting = product.quantity + delta;
  } else if (input.type === "out") {
    delta = -Math.abs(Math.round(input.amount));
    resulting = product.quantity + delta;
    if (resulting < 0) throw new Error("Stock insuficiente para registrar la salida");
  } else {
    resulting = Math.max(0, Math.round(input.amount));
    delta = resulting - product.quantity;
  }

  await db.update(products).set({ quantity: resulting }).where(eq(products.id, input.productId));
  await db.insert(inventoryMovements).values({
    productId: input.productId,
    type: input.type,
    quantity: delta,
    resultingQty: resulting,
    note: input.note?.trim() || null,
  });
}

export async function weeklyMovementSummary(): Promise<WeeklyPoint[]> {
  const rows = await db.select().from(inventoryMovements);
  const labels = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const today = new Date();
  const points: WeeklyPoint[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const value = rows
      .filter((r) => (r.createdAt ?? "").slice(0, 10) === key)
      .reduce((sum, r) => sum + Math.abs(r.quantity), 0);
    points.push({ label: labels[d.getDay()], value });
  }
  return points;
}
