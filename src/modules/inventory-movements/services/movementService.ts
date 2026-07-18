import { desc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { inventoryMovements, products } from "@/shared/db/schema";
import { discountAmountFor, type DiscountConfig } from "@/shared/utils/discount";
import { productDiscount } from "@/modules/products/types";
import type { CreateMovementInput, MovementView, SaleInfo, WeeklyPoint } from "../types";

export async function listMovements(): Promise<MovementView[]> {
  const [rows, prods] = await Promise.all([
    db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.id)),
    db.select({ id: products.id, name: products.name }).from(products),
  ]);
  const nameMap = new Map(prods.map((p) => [p.id, p.name]));
  return rows.map((r) => ({ ...r, productName: nameMap.get(r.productId) ?? "—" }));
}

/** Redondea a 3 decimales para evitar el ruido de punto flotante (ej. cables/peso). */
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Devuelve el detalle de venta (recibo) si el movimiento es una salida; null en otros casos. */
export async function createMovement(input: CreateMovementInput): Promise<SaleInfo | null> {
  const [product] = await db.select().from(products).where(eq(products.id, input.productId));
  if (!product) throw new Error("Producto no encontrado");

  let delta: number;
  let resulting: number;

  if (input.type === "in") {
    delta = round3(Math.abs(input.amount));
    resulting = round3(product.quantity + delta);
  } else if (input.type === "out") {
    delta = -round3(Math.abs(input.amount));
    resulting = round3(product.quantity + delta);
    if (resulting < 0) throw new Error("Stock insuficiente para registrar la salida");
  } else {
    resulting = Math.max(0, round3(input.amount));
    delta = round3(resulting - product.quantity);
  }

  // Solo las salidas registran un detalle de venta (precio y descuento aplicados).
  let sale: SaleInfo | null = null;
  if (input.type === "out") {
    const qty = Math.abs(delta);
    const base = product.price;
    const mode = input.discountMode ?? "none";

    let cfg: DiscountConfig = { active: false, type: "percent", percent: 0, fixed: 0 };
    if (mode === "product") {
      // "Activar descuento del producto": aplica su descuento configurado, esté activo o no.
      cfg = { ...productDiscount(product), active: true };
    } else if (mode === "manual") {
      const t = input.manualDiscountType ?? "percent";
      const v = input.manualDiscountValue ?? 0;
      cfg = { active: true, type: t, percent: t === "percent" ? v : 0, fixed: t === "amount" ? v : 0 };
    }

    const discountAmt = discountAmountFor(base, cfg);
    const finalUnit = Math.max(0, base - discountAmt);
    if (discountAmt > 0 && finalUnit < product.cost) {
      throw new Error("El descuento deja el precio de venta por debajo del costo del producto");
    }

    sale = {
      unitPrice: base,
      discountType: discountAmt > 0 ? cfg.type : null,
      discountValue: discountAmt > 0 ? (cfg.type === "percent" ? cfg.percent : cfg.fixed) : 0,
      finalUnitPrice: finalUnit,
      quantity: qty,
      saleTotal: Math.round(finalUnit * qty),
    };
  }

  await db.update(products).set({ quantity: resulting }).where(eq(products.id, input.productId));
  await db.insert(inventoryMovements).values({
    productId: input.productId,
    type: input.type,
    quantity: delta,
    resultingQty: resulting,
    note: input.note?.trim() || null,
    unitPrice: sale?.unitPrice ?? 0,
    discountType: sale?.discountType ?? null,
    discountValue: sale?.discountValue ?? 0,
    finalUnitPrice: sale?.finalUnitPrice ?? 0,
    saleTotal: sale?.saleTotal ?? 0,
  });

  return sale;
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
