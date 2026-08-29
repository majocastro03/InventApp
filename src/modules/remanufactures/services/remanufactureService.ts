import { desc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import {
  remanufactures,
  remanufactureMaterials,
  products,
  type RemanufactureStatus,
} from "@/shared/db/schema";
import type { DiscountType } from "@/shared/utils/discount";
import type { ProfitMode } from "@/shared/utils/pricing";
import type { RemanufactureView, RemanufactureStats } from "../types";

export interface MaterialInput {
  productId: number | null;
  description: string;
  quantity: number;
  unitCost: number;
}

export interface RemanufactureInput {
  name: string;
  baseProductId: number | null;
  employeeName: string | null;
  laborCost: number;
  salePrice: number;
  profitPercent: number;
  profitMode: ProfitMode;
  discountActive: boolean;
  discountType: DiscountType;
  discountPercent: number;
  discountFixed: number;
  status: RemanufactureStatus;
  notes: string | null;
  image: string | null;
  entryDate: string | null;
  materials: MaterialInput[];
}

function totals(input: RemanufactureInput): { materialsCost: number; totalCost: number } {
  const materialsCost = input.materials.reduce((sum, m) => sum + m.quantity * m.unitCost, 0);
  return { materialsCost, totalCost: materialsCost + input.laborCost };
}

export async function listRemanufactures(): Promise<RemanufactureView[]> {
  const [rows, mats, prods] = await Promise.all([
    db.select().from(remanufactures).orderBy(desc(remanufactures.createdAt)),
    db.select().from(remanufactureMaterials),
    db.select().from(products),
  ]);
  const prodMap = new Map(prods.map((p) => [p.id, p]));
  const matsByReman = new Map<number, typeof mats>();
  for (const m of mats) {
    const list = matsByReman.get(m.remanufactureId) ?? [];
    list.push(m);
    matsByReman.set(m.remanufactureId, list);
  }

  return rows.map((r) => ({
    ...r,
    baseProductName: r.baseProductId != null ? prodMap.get(r.baseProductId)?.name ?? null : null,
    baseProductDescription:
      r.baseProductId != null ? prodMap.get(r.baseProductId)?.description?.trim() || null : null,
    materials: matsByReman.get(r.id) ?? [],
  }));
}

export function computeStats(rows: RemanufactureView[]): RemanufactureStats {
  return {
    total: rows.length,
    inProcess: rows.filter((r) => r.status === "in_process").length,
    totalInvested: rows.reduce((sum, r) => sum + r.totalCost, 0),
    totalLabor: rows.reduce((sum, r) => sum + r.laborCost, 0),
  };
}

async function insertMaterials(remanufactureId: number, materials: MaterialInput[]): Promise<void> {
  if (materials.length === 0) return;
  await db.insert(remanufactureMaterials).values(
    materials.map((m) => ({
      remanufactureId,
      productId: m.productId,
      description: m.description,
      quantity: m.quantity,
      unitCost: m.unitCost,
      subtotal: m.quantity * m.unitCost,
    })),
  );
}

export async function createRemanufacture(input: RemanufactureInput): Promise<void> {
  const { materialsCost, totalCost } = totals(input);
  const [row] = await db
    .insert(remanufactures)
    .values({
      name: input.name,
      baseProductId: input.baseProductId,
      employeeName: input.employeeName,
      laborCost: input.laborCost,
      materialsCost,
      totalCost,
      salePrice: input.salePrice,
      profitPercent: input.profitPercent,
      profitMode: input.profitMode,
      discountActive: input.discountActive,
      discountType: input.discountType,
      discountPercent: input.discountPercent,
      discountFixed: input.discountFixed,
      status: input.status,
      notes: input.notes,
      image: input.image,
      entryDate: input.entryDate,
    })
    .returning();
  await insertMaterials(row.id, input.materials);
}

export async function updateRemanufacture(id: number, input: RemanufactureInput): Promise<void> {
  const { materialsCost, totalCost } = totals(input);
  await db
    .update(remanufactures)
    .set({
      name: input.name,
      baseProductId: input.baseProductId,
      employeeName: input.employeeName,
      laborCost: input.laborCost,
      materialsCost,
      totalCost,
      salePrice: input.salePrice,
      profitPercent: input.profitPercent,
      profitMode: input.profitMode,
      discountActive: input.discountActive,
      discountType: input.discountType,
      discountPercent: input.discountPercent,
      discountFixed: input.discountFixed,
      status: input.status,
      notes: input.notes,
      image: input.image,
      entryDate: input.entryDate,
    })
    .where(eq(remanufactures.id, id));
  await db.delete(remanufactureMaterials).where(eq(remanufactureMaterials.remanufactureId, id));
  await insertMaterials(id, input.materials);
}

export async function deleteRemanufacture(id: number): Promise<void> {
  await db.delete(remanufactureMaterials).where(eq(remanufactureMaterials.remanufactureId, id));
  await db.delete(remanufactures).where(eq(remanufactures.id, id));
}
