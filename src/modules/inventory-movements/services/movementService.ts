import { desc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { inventoryMovements, products, sales, type Product, type Sale } from "@/shared/db/schema";
import { discountAmountFor, type DiscountConfig } from "@/shared/utils/discount";
import { localDay } from "@/shared/utils/format";
import { logInfo } from "@/shared/utils/log";
import { productDiscount } from "@/modules/products/types";
import type {
  CreateMovementInput,
  CreateSaleInput,
  MovementView,
  ReceiptItem,
  SaleInfo,
  SaleLineInput,
  SaleResult,
  WeeklyPoint,
} from "../types";

export async function listMovements(): Promise<MovementView[]> {
  const [rows, prods] = await Promise.all([
    db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.id)),
    db
      .select({ id: products.id, name: products.name, description: products.description })
      .from(products),
  ]);
  const infoMap = new Map(prods.map((p) => [p.id, p]));
  return rows.map((r) => ({
    ...r,
    productName: infoMap.get(r.productId)?.name ?? "—",
    productDescription: infoMap.get(r.productId)?.description?.trim() || null,
  }));
}

/** Cabeceras de venta, de la más reciente a la más antigua. */
export function listSales(): Promise<Sale[]> {
  return db.select().from(sales).orderBy(desc(sales.id));
}

/**
 * Reconstruye las líneas de un recibo a partir del snapshot guardado en cada salida,
 * para poder reimprimirlo después (no se recalcula con los precios actuales).
 */
export function receiptItemsFor(lines: MovementView[], unitOf: Map<number, string>): ReceiptItem[] {
  return lines.map((l) => ({
    name: l.productName,
    description: l.productDescription,
    unit: unitOf.get(l.productId) ?? "u",
    sale: {
      unitPrice: l.unitPrice,
      discountType: l.discountType,
      discountValue: l.discountValue,
      finalUnitPrice: l.finalUnitPrice,
      quantity: Math.abs(l.quantity),
      saleTotal: l.saleTotal,
    },
  }));
}

/** Redondea a 3 decimales para evitar el ruido de punto flotante (ej. cables/peso). */
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * Registra entradas o ajustes de stock: un movimiento por producto.
 * Valida todas las líneas antes de escribir, para no dejar el registro a medias.
 * Las ventas (salidas) van por `createSale`.
 */
export async function createMovements(inputs: CreateMovementInput[]): Promise<void> {
  if (inputs.length === 0) throw new Error("No hay productos en el movimiento");
  if (new Set(inputs.map((i) => i.productId)).size !== inputs.length) {
    throw new Error("Hay productos repetidos en el movimiento");
  }

  const prepared: { product: Product; input: CreateMovementInput; delta: number; resulting: number }[] = [];

  for (const input of inputs) {
    const [product] = await db.select().from(products).where(eq(products.id, input.productId));
    if (!product) throw new Error("Producto no encontrado");

    if (!Number.isFinite(input.amount) || input.amount < 0) {
      throw new Error(`Cantidad inválida para "${product.name}"`);
    }

    let delta: number;
    let resulting: number;

    if (input.type === "in") {
      delta = round3(Math.abs(input.amount));
      if (delta <= 0) throw new Error(`La cantidad de "${product.name}" debe ser mayor a 0`);
      resulting = round3(product.quantity + delta);
    } else {
      // Ajuste: se recibe el total contado y se guarda la diferencia.
      resulting = Math.max(0, round3(input.amount));
      delta = round3(resulting - product.quantity);
    }

    prepared.push({ product, input, delta, resulting });
  }

  for (const { product, input, delta, resulting } of prepared) {
    await db.update(products).set({ quantity: resulting }).where(eq(products.id, product.id));
    await db.insert(inventoryMovements).values({
      productId: product.id,
      type: input.type,
      quantity: delta,
      resultingQty: resulting,
      note: input.note?.trim() || null,
    });

    const tipo = input.type === "in" ? "entrada" : "ajuste";
    logInfo(`[movimiento] ${tipo} de "${product.name}": ${delta} → stock ${resulting}`);
  }
}

/** Columnas de precio/descuento que necesita el cálculo de una venta. */
type SalePricing = Pick<
  Product,
  "price" | "discountActive" | "discountType" | "discountPercent" | "discountFixed"
>;

/**
 * Detalle de venta de un producto según el descuento elegido en su línea.
 * Se exporta para que el formulario muestre el mismo cálculo que se guardará.
 */
export function saleInfoFor(product: SalePricing, line: SaleLineInput): SaleInfo {
  const base = product.price;
  const qty = round3(Math.abs(line.quantity));

  let cfg: DiscountConfig = { active: false, type: "percent", percent: 0, fixed: 0 };
  if (line.discountMode === "product") {
    // "Descuento del producto": aplica su descuento configurado, esté activo o no.
    cfg = { ...productDiscount(product), active: true };
  } else if (line.discountMode === "manual") {
    const t = line.manualDiscountType ?? "percent";
    const v = line.manualDiscountValue ?? 0;
    cfg = { active: true, type: t, percent: t === "percent" ? v : 0, fixed: t === "amount" ? v : 0 };
  }

  const discountAmt = discountAmountFor(base, cfg);
  const finalUnit = Math.max(0, base - discountAmt);

  return {
    unitPrice: base,
    discountType: discountAmt > 0 ? cfg.type : null,
    discountValue: discountAmt > 0 ? (cfg.type === "percent" ? cfg.percent : cfg.fixed) : 0,
    finalUnitPrice: finalUnit,
    quantity: qty,
    saleTotal: Math.round(finalUnit * qty),
  };
}

/**
 * Registra una venta de uno o varios productos: una salida de stock por línea.
 * Valida todas las líneas antes de escribir para no dejar la venta a medias.
 */
export async function createSale(input: CreateSaleInput): Promise<SaleResult> {
  if (input.lines.length === 0) throw new Error("La venta no tiene productos");
  if (new Set(input.lines.map((l) => l.productId)).size !== input.lines.length) {
    throw new Error("Hay productos repetidos en la venta");
  }

  const note = input.note?.trim() || null;
  const prepared: { product: Product; sale: SaleInfo; resulting: number }[] = [];

  for (const line of input.lines) {
    const [product] = await db.select().from(products).where(eq(products.id, line.productId));
    if (!product) throw new Error("Producto no encontrado");

    const qty = round3(Math.abs(line.quantity));
    if (qty <= 0) throw new Error(`Cantidad inválida para "${product.name}"`);
    if (qty > product.quantity) throw new Error(`Stock insuficiente de "${product.name}"`);

    const sale = saleInfoFor(product, { ...line, quantity: qty });
    if (sale.unitPrice - sale.finalUnitPrice > 0 && sale.finalUnitPrice < product.cost) {
      throw new Error(`El descuento de "${product.name}" deja el precio de venta por debajo del costo`);
    }

    prepared.push({ product, sale, resulting: round3(product.quantity - qty) });
  }

  const lines = prepared.map(({ product, sale }) => ({ productId: product.id, sale }));
  const subtotal = lines.reduce((sum, l) => sum + Math.round(l.sale.unitPrice * l.sale.quantity), 0);
  const total = lines.reduce((sum, l) => sum + l.sale.saleTotal, 0);
  const discountTotal = Math.max(0, subtotal - total);

  // La cabecera va primero: las salidas nacen ya asociadas a su venta.
  const [header] = await db.insert(sales).values({ note, subtotal, discountTotal, total }).returning();

  for (const { product, sale, resulting } of prepared) {
    await db.update(products).set({ quantity: resulting }).where(eq(products.id, product.id));
    await db.insert(inventoryMovements).values({
      productId: product.id,
      type: "out",
      quantity: -sale.quantity,
      resultingQty: resulting,
      note,
      saleId: header.id,
      unitPrice: sale.unitPrice,
      discountType: sale.discountType,
      discountValue: sale.discountValue,
      finalUnitPrice: sale.finalUnitPrice,
      saleTotal: sale.saleTotal,
    });
  }

  const detalle = prepared.map(({ product, sale }) => `${product.name} x${sale.quantity}`).join(", ");
  logInfo(`[venta] #${header.id} · ${lines.length} línea(s) · total ${total} · ${detalle}`);

  return { saleId: header.id, lines, subtotal, discountTotal, total };
}

export async function weeklyMovementSummary(): Promise<WeeklyPoint[]> {
  const rows = await db.select().from(inventoryMovements);
  const labels = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const today = new Date();
  const points: WeeklyPoint[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = localDay(d.toISOString());
    const value = rows
      .filter((r) => localDay(r.createdAt) === key)
      .reduce((sum, r) => sum + Math.abs(r.quantity), 0);
    points.push({ label: labels[d.getDay()], value });
  }
  return points;
}
