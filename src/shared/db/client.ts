import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";
import { getExecutor } from "./exec";
import { runMigrations } from "./migrate";
import { seedDefaults } from "./seed";

export const db = drizzle(
  async (sql, params, method) => {
    const exec = await getExecutor();
    return exec.query(sql, params, method);
  },
  { schema },
);

let initPromise: Promise<void> | null = null;

/** Ensure the schema exists and the default admin user is present. Safe to call repeatedly. */
export function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await runMigrations();
      await seedDefaults();
    })();
  }
  return initPromise;
}
