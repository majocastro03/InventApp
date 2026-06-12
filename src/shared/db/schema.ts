import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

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
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  brandId: integer("brand_id").references(() => brands.id),
  categoryId: integer("category_id").references(() => categories.id),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  price: real("price").notNull().default(0),
  cost: real("cost").notNull().default(0),
  quantity: integer("quantity").notNull().default(0),
  minStock: integer("min_stock").notNull().default(0),
  shelfLocation: text("shelf_location"),
  entryDate: text("entry_date"),
  manualCode: text("manual_code"),
  barcode: text("barcode"),
  internalCode: text("internal_code"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export type MovementType = "in" | "out" | "adjustment";

export const inventoryMovements = sqliteTable("inventory_movements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id),
  type: text("type").notNull().$type<MovementType>(),
  quantity: integer("quantity").notNull(),
  resultingQty: integer("resulting_qty").notNull(),
  note: text("note"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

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
  status: text("status").notNull().$type<RemanufactureStatus>().default("in_process"),
  notes: text("notes"),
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
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type InventoryMovement = typeof inventoryMovements.$inferSelect;
export type NewInventoryMovement = typeof inventoryMovements.$inferInsert;
export type Remanufacture = typeof remanufactures.$inferSelect;
export type NewRemanufacture = typeof remanufactures.$inferInsert;
export type RemanufactureMaterial = typeof remanufactureMaterials.$inferSelect;
export type NewRemanufactureMaterial = typeof remanufactureMaterials.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
