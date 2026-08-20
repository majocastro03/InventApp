import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type { DiscountType } from "@/shared/utils/discount";
import type { ProfitMode } from "@/shared/utils/pricing";

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
});

export const brands = sqliteTable("brands", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
});

export type SupplierDocType = "nit" | "cc";
export type SupplierPersonType = "natural" | "juridica";

export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  personType: text("person_type").$type<SupplierPersonType>().default("juridica"),
  docType: text("doc_type").$type<SupplierDocType>().default("nit"),
  docNumber: text("doc_number"),
  verificationDigit: text("verification_digit"),
  address: text("address"),
  phone: text("phone"),
  mobile: text("mobile"),
  email: text("email"),
  logo: text("logo"),
});

// Relación N:N entre proveedores y las categorías que venden.
export const supplierCategories = sqliteTable("supplier_categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  supplierId: integer("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
});

/** Inventario al que pertenece un producto: general o de electrónica. */
export type InventoryKind = "general" | "electronica";

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  brandId: integer("brand_id").references(() => brands.id),
  categoryId: integer("category_id").references(() => categories.id),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  price: real("price").notNull().default(0),
  discountPercent: real("discount_percent").notNull().default(0),
  discountFixed: real("discount_fixed").notNull().default(0),
  discountType: text("discount_type").$type<DiscountType>().notNull().default("percent"),
  discountActive: integer("discount_active", { mode: "boolean" }).notNull().default(false),
  cost: real("cost").notNull().default(0),
  profitPercent: real("profit_percent").notNull().default(0),
  /** Cómo se leyó `profitPercent` al calcular el precio: margen sobre la venta o recargo sobre el costo. */
  profitMode: text("profit_mode").$type<ProfitMode>().notNull().default("margin"),
  quantity: real("quantity").notNull().default(0),
  minStock: real("min_stock").notNull().default(0),
  unit: text("unit").notNull().default("unidad"),
  shelfLocation: text("shelf_location"),
  entryDate: text("entry_date"),
  manualCode: text("manual_code"),
  barcode: text("barcode"),
  internalCode: text("internal_code"),
  image: text("image"),
  inventory: text("inventory").$type<InventoryKind>().notNull().default("general"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

/**
 * Cabecera de una venta: agrupa las salidas de stock de todos sus productos.
 * Los totales quedan guardados como snapshot para que el recibo siga siendo fiel
 * aunque después cambien los precios de los productos.
 */
export const sales = sqliteTable("sales", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  note: text("note"),
  /** Suma de las líneas sin descuento. */
  subtotal: real("subtotal").notNull().default(0),
  discountTotal: real("discount_total").notNull().default(0),
  total: real("total").notNull().default(0),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export type MovementType = "in" | "out" | "adjustment";

export const inventoryMovements = sqliteTable("inventory_movements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id),
  type: text("type").notNull().$type<MovementType>(),
  quantity: real("quantity").notNull(),
  resultingQty: real("resulting_qty").notNull(),
  note: text("note"),
  /** Venta a la que pertenece esta salida. Null en entradas y ajustes. */
  saleId: integer("sale_id").references(() => sales.id),
  // Snapshot de venta (solo salidas): precios y descuento aplicados en ese momento.
  unitPrice: real("unit_price").notNull().default(0),
  discountType: text("discount_type").$type<DiscountType>(),
  discountValue: real("discount_value").notNull().default(0),
  finalUnitPrice: real("final_unit_price").notNull().default(0),
  saleTotal: real("sale_total").notNull().default(0),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

/** Número visible de una venta, derivado de su id (no se guarda). */
export const saleCode = (id: number): string => `VTA-${String(id).padStart(5, "0")}`;

export type RemanufactureStatus = "in_process" | "finished";

export const remanufactures = sqliteTable("remanufactures", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  baseProductId: integer("base_product_id").references(() => products.id),
  employeeName: text("employee_name"),
  laborCost: real("labor_cost").notNull().default(0),
  materialsCost: real("materials_cost").notNull().default(0),
  totalCost: real("total_cost").notNull().default(0),
  salePrice: real("sale_price").notNull().default(0),
  profitPercent: real("profit_percent").notNull().default(0),
  /** Ver `products.profitMode`. */
  profitMode: text("profit_mode").$type<ProfitMode>().notNull().default("margin"),
  discountActive: integer("discount_active", { mode: "boolean" }).notNull().default(false),
  discountType: text("discount_type").$type<DiscountType>().notNull().default("percent"),
  discountPercent: real("discount_percent").notNull().default(0),
  discountFixed: real("discount_fixed").notNull().default(0),
  status: text("status").notNull().$type<RemanufactureStatus>().default("in_process"),
  notes: text("notes"),
  image: text("image"),
  entryDate: text("entry_date"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export const remanufactureMaterials = sqliteTable("remanufacture_materials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  remanufactureId: integer("remanufacture_id")
    .notNull()
    .references(() => remanufactures.id),
  productId: integer("product_id").references(() => products.id),
  description: text("description").notNull(),
  quantity: real("quantity").notNull().default(1),
  unitCost: real("unit_cost").notNull().default(0),
  subtotal: real("subtotal").notNull().default(0),
});

/** Datos legales/comerciales de la empresa (fila única). Se muestran en los recibos. */
export const company = sqliteTable("company", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  legalName: text("legal_name"),
  nit: text("nit"),
  verificationDigit: text("verification_digit"),
  regime: text("regime"),
  address: text("address"),
  city: text("city"),
  phone: text("phone"),
  mobile: text("mobile"),
  email: text("email"),
  website: text("website"),
  legalNote: text("legal_note"),
  logo: text("logo"),
});

export type UserRole = "admin" | "user";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  name: text("name"),
  role: text("role").notNull().$type<UserRole>().default("user"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;
export type Supplier = typeof suppliers.$inferSelect;
export type NewSupplier = typeof suppliers.$inferInsert;
export type SupplierCategory = typeof supplierCategories.$inferSelect;
export type NewSupplierCategory = typeof supplierCategories.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type InventoryMovement = typeof inventoryMovements.$inferSelect;
export type NewInventoryMovement = typeof inventoryMovements.$inferInsert;
export type Sale = typeof sales.$inferSelect;
export type NewSale = typeof sales.$inferInsert;
export type Remanufacture = typeof remanufactures.$inferSelect;
export type NewRemanufacture = typeof remanufactures.$inferInsert;
export type RemanufactureMaterial = typeof remanufactureMaterials.$inferSelect;
export type NewRemanufactureMaterial = typeof remanufactureMaterials.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Company = typeof company.$inferSelect;
export type NewCompany = typeof company.$inferInsert;
