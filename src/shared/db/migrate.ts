import { logInfo } from "@/shared/utils/log";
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
    email TEXT,
    logo TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS supplier_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
    category_id INTEGER NOT NULL REFERENCES categories(id)
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    brand_id INTEGER REFERENCES brands(id),
    category_id INTEGER REFERENCES categories(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    price REAL NOT NULL DEFAULT 0,
    discount_percent REAL NOT NULL DEFAULT 0,
    discount_fixed REAL NOT NULL DEFAULT 0,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_active INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    profit_percent REAL NOT NULL DEFAULT 0,
    profit_mode TEXT NOT NULL DEFAULT 'margin',
    quantity REAL NOT NULL DEFAULT 0,
    min_stock REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'unidad',
    shelf_location TEXT,
    entry_date TEXT,
    manual_code TEXT,
    barcode TEXT,
    internal_code TEXT,
    image TEXT,
    inventory TEXT NOT NULL DEFAULT 'general',
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    note TEXT,
    subtotal REAL NOT NULL DEFAULT 0,
    discount_total REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
  )`,
  `CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    type TEXT NOT NULL,
    quantity REAL NOT NULL,
    resulting_qty REAL NOT NULL,
    note TEXT,
    sale_id INTEGER REFERENCES sales(id),
    unit_price REAL NOT NULL DEFAULT 0,
    discount_type TEXT,
    discount_value REAL NOT NULL DEFAULT 0,
    final_unit_price REAL NOT NULL DEFAULT 0,
    sale_total REAL NOT NULL DEFAULT 0,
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
    profit_percent REAL NOT NULL DEFAULT 0,
    profit_mode TEXT NOT NULL DEFAULT 'margin',
    discount_active INTEGER NOT NULL DEFAULT 0,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_percent REAL NOT NULL DEFAULT 0,
    discount_fixed REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_process',
    notes TEXT,
    image TEXT,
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
  `CREATE TABLE IF NOT EXISTS company (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    legal_name TEXT,
    nit TEXT,
    verification_digit TEXT,
    regime TEXT,
    address TEXT,
    city TEXT,
    phone TEXT,
    mobile TEXT,
    email TEXT,
    website TEXT,
    legal_note TEXT,
    logo TEXT
  )`,
];

// Índices creados DESPUÉS de las adiciones de columnas, porque algunos referencian
// columnas nuevas (p. ej. products.inventory) que no existen en bases instaladas
// hasta que COLUMN_ADDITIONS las agrega.
const INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_products_name ON products(name)`,
  `CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_sale ON inventory_movements(sale_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reman_materials_reman ON remanufacture_materials(remanufacture_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_inventory ON products(inventory)`,
  `CREATE INDEX IF NOT EXISTS idx_supplier_categories_supplier ON supplier_categories(supplier_id)`,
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
    logo: "TEXT",
  },
  products: {
    description: "TEXT",
    discount_percent: "REAL NOT NULL DEFAULT 0",
    discount_fixed: "REAL NOT NULL DEFAULT 0",
    discount_type: "TEXT NOT NULL DEFAULT 'percent'",
    discount_active: "INTEGER NOT NULL DEFAULT 0",
    profit_percent: "REAL NOT NULL DEFAULT 0",
    // DEFAULT 'markup' (y no 'margin' como en el CREATE TABLE) a propósito: los productos
    // que ya existen se calcularon con la fórmula vieja, costo × (1 + %), que es un recargo.
    profit_mode: "TEXT NOT NULL DEFAULT 'markup'",
    unit: "TEXT NOT NULL DEFAULT 'unidad'",
    image: "TEXT",
    inventory: "TEXT NOT NULL DEFAULT 'general'",
  },
  remanufactures: {
    profit_percent: "REAL NOT NULL DEFAULT 0",
    // Igual que en products: lo ya registrado venía de la fórmula de recargo.
    profit_mode: "TEXT NOT NULL DEFAULT 'markup'",
    discount_active: "INTEGER NOT NULL DEFAULT 0",
    discount_type: "TEXT NOT NULL DEFAULT 'percent'",
    discount_percent: "REAL NOT NULL DEFAULT 0",
    discount_fixed: "REAL NOT NULL DEFAULT 0",
    image: "TEXT",
  },
  inventory_movements: {
    // Sin REFERENCES: en un ALTER TABLE la columna nueva ya nace en NULL y las claves
    // foráneas no están activadas, así que solo añadiría ruido al DDL.
    sale_id: "INTEGER",
    unit_price: "REAL NOT NULL DEFAULT 0",
    discount_type: "TEXT",
    discount_value: "REAL NOT NULL DEFAULT 0",
    final_unit_price: "REAL NOT NULL DEFAULT 0",
    sale_total: "REAL NOT NULL DEFAULT 0",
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

  // ¿La tabla products ya existía SIN la columna discount_active? Entonces tiene datos
  // de descuento (discount_percent) del modelo anterior que hay que preservar como activos.
  const productsBefore = await existingColumns(exec, "products");
  const backfillProductsDiscount = !productsBefore.has("discount_active");

  for (const [table, columns] of Object.entries(COLUMN_ADDITIONS)) {
    const present = await existingColumns(exec, table);
    for (const [column, definition] of Object.entries(columns)) {
      if (!present.has(column)) {
        await exec.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        logInfo(`[migración] columna agregada: ${table}.${column}`);
      }
    }
  }

  // Backfill de una sola vez: un producto con descuento % > 0 conserva su descuento activo.
  if (backfillProductsDiscount) {
    await exec.exec(`UPDATE products SET discount_active = 1 WHERE discount_percent > 0`);
  }

  for (const [table, columns] of Object.entries(COLUMN_REMOVALS)) {
    const present = await existingColumns(exec, table);
    for (const column of columns) {
      if (present.has(column)) {
        await exec.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`);
        logInfo(`[migración] columna eliminada: ${table}.${column}`);
      }
    }
  }

  // Los índices van al final: ya existen todas las columnas que referencian.
  for (const stmt of INDEXES) {
    await exec.exec(stmt);
  }
}
