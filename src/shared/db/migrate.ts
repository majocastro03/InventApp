import { getExecutor, type SqlExecutor } from "./exec";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    person_type TEXT DEFAULT 'juridica',
    doc_type TEXT DEFAULT 'nit',
    doc_number TEXT,
    verification_digit TEXT,
    address TEXT,
    phone TEXT,
    mobile TEXT,
    email TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand_id INTEGER REFERENCES brands(id),
    category_id INTEGER REFERENCES categories(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    price REAL NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL DEFAULT 0,
    min_stock INTEGER NOT NULL DEFAULT 0,
    shelf_location TEXT,
    entry_date TEXT,
    manual_code TEXT,
    barcode TEXT,
    internal_code TEXT,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    resulting_qty INTEGER NOT NULL,
    note TEXT,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE TABLE IF NOT EXISTS remanufactures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    base_product_id INTEGER REFERENCES products(id),
    employee_name TEXT,
    labor_cost REAL NOT NULL DEFAULT 0,
    materials_cost REAL NOT NULL DEFAULT 0,
    total_cost REAL NOT NULL DEFAULT 0,
    sale_price REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_process',
    notes TEXT,
    entry_date TEXT,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE TABLE IF NOT EXISTS remanufacture_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    remanufacture_id INTEGER NOT NULL REFERENCES remanufactures(id),
    product_id INTEGER REFERENCES products(id),
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit_cost REAL NOT NULL DEFAULT 0,
    subtotal REAL NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_products_name ON products(name)`,
  `CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reman_materials_reman ON remanufacture_materials(remanufacture_id)`,
];

// Columns added to tables that may already exist from an earlier version.
// Applied idempotently: only added when missing, so existing data is preserved.
const COLUMN_ADDITIONS: Record<string, Record<string, string>> = {
  suppliers: {
    person_type: "TEXT DEFAULT 'juridica'",
    doc_type: "TEXT DEFAULT 'nit'",
    doc_number: "TEXT",
    verification_digit: "TEXT",
    mobile: "TEXT",
    email: "TEXT",
  },
};

// Columns removed from tables that may still have them from an earlier version.
// Dropped idempotently: only when present. DESTRUCTIVO — borra la columna y sus datos.
const COLUMN_REMOVALS: Record<string, string[]> = {
  suppliers: ["salesperson"],
};

async function existingColumns(exec: SqlExecutor, table: string): Promise<Set<string>> {
  // PRAGMA table_info returns one row per column; the column name is at index 1.
  const { rows } = await exec.query(`PRAGMA table_info(${table})`, [], "all");
  return new Set(rows.map((r) => (r as unknown[])[1] as string));
}

export async function runMigrations(): Promise<void> {
  const exec = await getExecutor();
  for (const stmt of STATEMENTS) {
    await exec.exec(stmt);
  }

  for (const [table, columns] of Object.entries(COLUMN_ADDITIONS)) {
    const present = await existingColumns(exec, table);
    for (const [column, definition] of Object.entries(columns)) {
      if (!present.has(column)) {
        await exec.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }
  }

  for (const [table, columns] of Object.entries(COLUMN_REMOVALS)) {
    const present = await existingColumns(exec, table);
    for (const column of columns) {
      if (present.has(column)) {
        await exec.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`);
      }
    }
  }
}
