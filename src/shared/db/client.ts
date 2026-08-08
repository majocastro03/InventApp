import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";
import { getExecutor } from "./exec";
import { runMigrations } from "./migrate";
import { backfillSales } from "./backfill";
import { seedDefaults } from "./seed";

export const db = drizzle(
  async (sql, params, method) => {
    const exec = await getExecutor();
    return exec.query(sql, params, method);
  },
  { schema },
);

/** Run a raw SQL statement on the active executor (used for maintenance like VACUUM INTO). */
export async function execRaw(sql: string): Promise<void> {
  const exec = await getExecutor();
  await exec.exec(sql);
}

let initPromise: Promise<void> | null = null;

/** Ensure the schema exists and the default admin user is present. Safe to call repeatedly. */
export function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await runMigrations();
      // Después de las migraciones: necesita la columna sale_id ya creada.
      await backfillSales();
      await seedDefaults();
    })();
  }
  return initPromise;
}
