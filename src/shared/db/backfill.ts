import { parseAppDate } from "@/shared/utils/format";
import { logInfo } from "@/shared/utils/log";
import { getExecutor } from "./exec";

/**
 * Reconstruye las ventas de las bases anteriores a la tabla `sales`.
 *
 * Hasta esa versión, una venta de varios productos se guardaba como varias salidas sueltas
 * en `inventory_movements`, sin nada que las relacionara. Se vuelven a agrupar usando lo
 * único que comparten: la **nota** y el **momento** en que se escribieron (`createSale`
 * insertaba las líneas seguidas, dentro del mismo segundo).
 *
 * Es idempotente: solo mira las salidas con `sale_id` nulo, y las ventas nuevas ya nacen
 * con su cabecera, así que a partir de aquí no vuelve a encontrar nada que hacer.
 */

/** Margen entre líneas de una misma venta. `CURRENT_TIMESTAMP` tiene resolución de 1 s. */
const MAX_GAP_MS = 2000;

interface LegacyLine {
  id: number;
  productId: number;
  note: string | null;
  quantity: number;
  unitPrice: number;
  saleTotal: number;
  createdAt: string | null;
  time: number | null;
}

const normalizedNote = (note: string | null): string => (note ?? "").trim();

/** ¿La línea pertenece a la misma venta que el grupo que se viene armando? */
function belongsTo(group: LegacyLine[], line: LegacyLine): boolean {
  const first = group[0];
  if (normalizedNote(first.note) !== normalizedNote(line.note)) return false;
  // Sin fecha no hay forma de saberlo: se deja como venta aparte.
  if (first.time == null || line.time == null) return false;
  if (Math.abs(line.time - first.time) > MAX_GAP_MS) return false;
  // Una venta nunca repite producto: si se repite, es otra venta.
  return !group.some((g) => g.productId === line.productId);
}

export async function backfillSales(): Promise<void> {
  const exec = await getExecutor();

  const { rows } = await exec.query(
    `SELECT id, product_id, note, quantity, unit_price, sale_total, created_at
       FROM inventory_movements
      WHERE type = 'out' AND sale_id IS NULL
      ORDER BY id`,
    [],
    "all",
  );
  if (rows.length === 0) return;

  const lines: LegacyLine[] = (rows as unknown[][]).map((r) => {
    const createdAt = (r[6] as string | null) ?? null;
    return {
      id: Number(r[0]),
      productId: Number(r[1]),
      note: (r[2] as string | null) ?? null,
      quantity: Number(r[3]) || 0,
      unitPrice: Number(r[4]) || 0,
      saleTotal: Number(r[5]) || 0,
      createdAt,
      time: parseAppDate(createdAt)?.getTime() ?? null,
    };
  });

  const groups: LegacyLine[][] = [];
  for (const line of lines) {
    const current = groups[groups.length - 1];
    if (current && belongsTo(current, line)) current.push(line);
    else groups.push([line]);
  }

  for (const group of groups) {
    const subtotal = group.reduce((sum, l) => sum + Math.round(l.unitPrice * Math.abs(l.quantity)), 0);
    const total = group.reduce((sum, l) => sum + l.saleTotal, 0);

    const { rows: created } = await exec.query(
      `INSERT INTO sales (note, subtotal, discount_total, total, created_at)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
      [normalizedNote(group[0].note) || null, subtotal, Math.max(0, subtotal - total), total, group[0].createdAt],
      "all",
    );
    const saleId = Number((created as unknown[][])[0]?.[0]);
    if (!Number.isFinite(saleId)) throw new Error("No se pudo crear la venta al reconstruir el histórico");

    const placeholders = group.map(() => "?").join(", ");
    await exec.query(
      `UPDATE inventory_movements SET sale_id = ? WHERE id IN (${placeholders})`,
      [saleId, ...group.map((l) => l.id)],
      "run",
    );
  }

  const multi = groups.filter((g) => g.length > 1).length;
  logInfo(
    `[migración] ventas reconstruidas: ${groups.length} a partir de ${lines.length} salidas` +
      ` (${multi} con varios productos)`,
  );
}
