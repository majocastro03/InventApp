import { db } from "./client";
import { brands, categories, products, suppliers, inventoryMovements } from "./schema";

const daysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

export async function seedIfEmpty(): Promise<void> {
  const existing = await db.select({ id: products.id }).from(products).limit(1);
  if (existing.length > 0) return;

  const cats = await db
    .insert(categories)
    .values([
      { name: "Filtros" },
      { name: "Lubricantes" },
      { name: "Correas" },
      { name: "Eléctricos" },
      { name: "Sellos" },
      { name: "Mangueras" },
    ])
    .returning();
  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id])) as Record<string, number>;

  const brs = await db
    .insert(brands)
    .values([{ name: "Caterpillar" }, { name: "Bosch" }, { name: "JCB" }, { name: "Komatsu" }, { name: "Genérica" }])
    .returning();
  const br = Object.fromEntries(brs.map((b) => [b.name, b.id])) as Record<string, number>;

  const sups = await db
    .insert(suppliers)
    .values([
      { name: "Repuestos Andinos S.A.S", salesperson: "Juan Pérez", address: "Cra 50 #12-34, Bogotá", phone: "601 4567890" },
      { name: "Maquinaria del Valle Ltda", salesperson: "Ana Gómez", address: "Cll 8 #23-10, Cali", phone: "602 3344556" },
      { name: "Importadora Diésel Norte", salesperson: "Carlos Ruiz", address: "Autopista Norte km 5, Medellín", phone: "604 7788990" },
    ])
    .returning();
  const sup = Object.fromEntries(sups.map((s) => [s.name, s.id])) as Record<string, number>;

  const created = await db
    .insert(products)
    .values([
      { name: "Filtro de aceite hidráulico", categoryId: cat["Filtros"], brandId: br["Caterpillar"], supplierId: sup["Repuestos Andinos S.A.S"], price: 85000, cost: 52000, quantity: 15, minStock: 10, shelfLocation: "A-01", entryDate: daysAgo(20), internalCode: "INV-00001", barcode: "7701234500011" },
      { name: "Aceite motor 15W40 (galón)", categoryId: cat["Lubricantes"], brandId: br["Bosch"], supplierId: sup["Importadora Diésel Norte"], price: 120000, cost: 70000, quantity: 3, minStock: 10, shelfLocation: "B-02", entryDate: daysAgo(18), internalCode: "INV-00002" },
      { name: "Correa de alternador CAT", categoryId: cat["Correas"], brandId: br["Caterpillar"], supplierId: sup["Repuestos Andinos S.A.S"], price: 350000, cost: 210000, quantity: 8, minStock: 5, shelfLocation: "C-04", entryDate: daysAgo(15), internalCode: "INV-00003" },
      { name: "Bujías de precalentamiento", categoryId: cat["Eléctricos"], brandId: br["Bosch"], supplierId: sup["Importadora Diésel Norte"], price: 95000, cost: 55000, quantity: 2, minStock: 8, shelfLocation: "D-01", entryDate: daysAgo(12), internalCode: "INV-00004" },
      { name: "Kit de sellos hidráulicos", categoryId: cat["Sellos"], brandId: br["JCB"], supplierId: sup["Maquinaria del Valle Ltda"], price: 280000, cost: 175000, quantity: 12, minStock: 6, shelfLocation: "E-03", entryDate: daysAgo(10), internalCode: "INV-00005" },
      { name: "Filtro de aire primario", categoryId: cat["Filtros"], brandId: br["Komatsu"], supplierId: sup["Maquinaria del Valle Ltda"], price: 145000, cost: 90000, quantity: 4, minStock: 8, shelfLocation: "A-02", entryDate: daysAgo(9), internalCode: "INV-00006" },
      { name: 'Manguera hidráulica 1/2"', categoryId: cat["Mangueras"], brandId: br["Genérica"], supplierId: sup["Repuestos Andinos S.A.S"], price: 65000, cost: 38000, quantity: 25, minStock: 10, shelfLocation: "F-05", entryDate: daysAgo(7), internalCode: "INV-00007" },
      { name: "Aceite hidráulico ISO 68 (galón)", categoryId: cat["Lubricantes"], brandId: br["Bosch"], supplierId: sup["Importadora Diésel Norte"], price: 110000, cost: 65000, quantity: 18, minStock: 10, shelfLocation: "B-03", entryDate: daysAgo(6), internalCode: "INV-00008" },
      { name: "Sensor de temperatura", categoryId: cat["Eléctricos"], brandId: br["Caterpillar"], supplierId: sup["Repuestos Andinos S.A.S"], price: 210000, cost: 130000, quantity: 1, minStock: 5, shelfLocation: "D-02", entryDate: daysAgo(4), internalCode: "INV-00009" },
      { name: "Empaque de culata", categoryId: cat["Sellos"], brandId: br["Komatsu"], supplierId: sup["Maquinaria del Valle Ltda"], price: 190000, cost: 120000, quantity: 7, minStock: 4, shelfLocation: "E-04", entryDate: daysAgo(2), internalCode: "INV-00010" },
    ])
    .returning();
  const p = Object.fromEntries(created.map((row) => [row.name, row])) as Record<string, typeof created[number]>;

  await db.insert(inventoryMovements).values([
    { productId: p["Filtro de aceite hidráulico"].id, type: "in", quantity: 20, resultingQty: 20, note: "Compra inicial", createdAt: daysAgo(6) },
    { productId: p["Aceite motor 15W40 (galón)"].id, type: "out", quantity: -5, resultingQty: 8, note: "Servicio OS-018", createdAt: daysAgo(5) },
    { productId: p["Correa de alternador CAT"].id, type: "in", quantity: 10, resultingQty: 10, note: "Reposición", createdAt: daysAgo(4) },
    { productId: p["Bujías de precalentamiento"].id, type: "out", quantity: -6, resultingQty: 2, note: "Servicio OS-021", createdAt: daysAgo(3) },
    { productId: p["Filtro de aire primario"].id, type: "out", quantity: -4, resultingQty: 4, note: "Servicio OS-024", createdAt: daysAgo(2) },
    { productId: p["Sensor de temperatura"].id, type: "adjustment", quantity: -1, resultingQty: 1, note: "Ajuste por conteo físico", createdAt: daysAgo(1) },
    { productId: p['Manguera hidráulica 1/2"'].id, type: "in", quantity: 25, resultingQty: 25, note: "Compra inicial", createdAt: daysAgo(1) },
    { productId: p["Aceite hidráulico ISO 68 (galón)"].id, type: "out", quantity: -2, resultingQty: 18, note: "Servicio OS-026", createdAt: daysAgo(0) },
  ]);
}
