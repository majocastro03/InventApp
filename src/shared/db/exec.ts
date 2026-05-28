import { isTauri } from "@tauri-apps/api/core";
import type { SqlJsStatic } from "sql.js";

export type SqlMethod = "all" | "get" | "run" | "values";

export interface SqlExecutor {
  /** Run a query coming from the drizzle sqlite-proxy driver. */
  query(sql: string, params: unknown[], method: SqlMethod): Promise<{ rows: unknown[] }>;
  /** Run a single DDL / raw statement (used by migrations). */
  exec(sql: string): Promise<void>;
}

const sanitize = (params: unknown[]) => params.map((p) => (p === undefined ? null : p));

const mutates = (sql: string) =>
  /^\s*(insert|update|delete|create|drop|alter|replace|begin|commit|pragma)/i.test(sql) ||
  /\breturning\b/i.test(sql);

// ---------------------------------------------------------------------------
// Tauri executor — native SQLite file via tauri-plugin-sql.
// ---------------------------------------------------------------------------
async function createTauriExecutor(): Promise<SqlExecutor> {
  const { default: Database } = await import("@tauri-apps/plugin-sql");
  const db = await Database.load("sqlite:inventapp.db");

  return {
    async query(sql, params, method) {
      const args = sanitize(params);
      if (method === "run") {
        await db.execute(sql, args);
        return { rows: [] };
      }
      const result = (await db.select(sql, args)) as Record<string, unknown>[];
      if (method === "get") {
        return { rows: result.length ? Object.values(result[0]) : [] };
      }
      return { rows: result.map((r) => Object.values(r)) };
    },
    async exec(sql) {
      await db.execute(sql, []);
    },
  };
}

// ---------------------------------------------------------------------------
// sql.js executor — in-memory SQLite (WASM) persisted to localStorage.
// Used for browser-based development and visual preview.
// ---------------------------------------------------------------------------
const STORAGE_KEY = "inventapp.sqlite";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function createSqlJsExecutor(): Promise<SqlExecutor> {
  // sql.js is a UMD/CJS module; depending on Vite's interop the init function
  // can land on the namespace, `.default`, or `.default.default`. Pick whichever is callable.
  const mod = (await import("sql.js")) as unknown as Record<string, unknown>;
  const candidates = [mod, mod.default, (mod.default as Record<string, unknown> | undefined)?.default];
  const initSqlJs = candidates.find((c) => typeof c === "function") as
    | ((config?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>)
    | undefined;
  if (!initSqlJs) throw new Error("No se pudo cargar sql.js");

  const wasmUrl = (await import("sql.js/dist/sql-wasm.wasm?url")).default;
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });

  const saved = localStorage.getItem(STORAGE_KEY);
  const db = saved ? new SQL.Database(fromBase64(saved)) : new SQL.Database();

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const persist = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, toBase64(db.export()));
      } catch (e) {
        console.error("No se pudo persistir la base sql.js", e);
      }
    }, 150);
  };

  const runStatement = (sql: string, params: unknown[], single: boolean) => {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(sanitize(params) as never);
      const rows: unknown[][] = [];
      while (stmt.step()) {
        rows.push(stmt.get() as unknown[]);
        if (single) break;
      }
      return rows;
    } finally {
      stmt.free();
    }
  };

  return {
    async query(sql, params, method) {
      if (method === "run") {
        db.run(sql, sanitize(params) as never);
        persist();
        return { rows: [] };
      }
      const rows = runStatement(sql, params, method === "get");
      if (mutates(sql)) persist();
      if (method === "get") return { rows: rows[0] ?? [] };
      return { rows };
    },
    async exec(sql) {
      db.run(sql);
      persist();
    },
  };
}

let executorPromise: Promise<SqlExecutor> | null = null;

export function getExecutor(): Promise<SqlExecutor> {
  if (!executorPromise) {
    executorPromise = isTauri() ? createTauriExecutor() : createSqlJsExecutor();
  }
  return executorPromise;
}
