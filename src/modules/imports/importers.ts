import type { NewProduct } from "@/shared/db/schema";
import { listCategories, createCategory } from "@/modules/categories/services/categoryService";
import { listBrands, createBrand } from "@/modules/brands/services/brandService";
import { listSuppliers, createSupplier, setSupplierCategories } from "@/modules/suppliers/services/supplierService";
import { listProducts, createProduct } from "@/modules/products/services/productService";
import { nitVerificationDigit } from "@/modules/suppliers/nit";
import {
  rowGetter,
  text,
  digits,
  parseAmount,
  parseDateValue,
  normKey,
  type RawRow,
} from "./services/excel";

/** Normaliza el texto de una celda a una unidad de medida conocida. */
function parseUnit(v: string): string {
  const s = normKey(v);
  if (!s) return "unidad";
  if (["m", "metro", "metros"].includes(s)) return "metros";
  if (["cm", "centimetro", "centimetros"].includes(s)) return "centimetros";
  if (["kg", "kilo", "kilos", "kilogramo", "kilogramos"].includes(s)) return "kilogramos";
  if (["g", "gr", "gramo", "gramos"].includes(s)) return "gramos";
  if (["l", "lt", "litro", "litros"].includes(s)) return "litros";
  return "unidad";
}

/** Separa una celda con nombres de categorías ("Filtros, Lubricantes") en una lista. */
function splitList(v: string): string[] {
  return v
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
import type { AnalyzedRow, EntityImporter, ImportResult, RowStatus } from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Construye una fila analizada, recortando el payload a las filas nuevas. */
function makeRow(
  index: number,
  display: string[],
  status: RowStatus,
  message?: string,
  payload?: unknown,
): AnalyzedRow {
  return { rowNumber: index + 1, display, status, message, payload: status === "new" ? payload : undefined };
}

/** Cuenta duplicados y errores de un conjunto ya analizado (para el resultado). */
function tally(rows: AnalyzedRow[]) {
  return {
    duplicates: rows.filter((r) => r.status === "duplicate").length,
    errors: rows.filter((r) => r.status === "error").length,
  };
}

// ─────────────────────────────────────────────────────────── Categorías ──

interface CategoryPayload {
  name: string;
  description: string | null;
}

export const categoriesImporter: EntityImporter = {
  key: "categories",
  label: "Categorías",
  sheetName: "Categorías",
  fileBase: "categorias",
  description: "Cada fila es una categoría. Las que ya existan (mismo nombre) se omiten.",
  templateHeaders: ["Nombre", "Descripción"],
  templateExample: ["Filtros", "Filtros de aceite, aire y combustible"],
  previewColumns: ["Nombre", "Descripción"],

  async analyze(rows: RawRow[]): Promise<AnalyzedRow[]> {
    const existing = await listCategories();
    const seen = new Set(existing.map((c) => c.name.trim().toLowerCase()));
    const inFile = new Set<string>();

    return rows.map((raw, i) => {
      const g = rowGetter(raw);
      const name = text(g("Nombre"));
      const description = text(g("Descripción"));
      const display = [name || "—", description || "—"];

      if (!name) return makeRow(i, display, "error", "Falta el nombre");
      const key = name.toLowerCase();
      if (seen.has(key)) return makeRow(i, display, "duplicate", "Ya existe una categoría con ese nombre");
      if (inFile.has(key)) return makeRow(i, display, "duplicate", "Repetida en el archivo");
      inFile.add(key);

      const payload: CategoryPayload = { name, description: description || null };
      return makeRow(i, display, "new", undefined, payload);
    });
  },

  async commit(rows: AnalyzedRow[]): Promise<ImportResult> {
    const news = rows.filter((r) => r.status === "new");
    let inserted = 0;
    for (const r of news) {
      await createCategory(r.payload as CategoryPayload);
      inserted++;
    }
    return { inserted, ...tally(rows) };
  },
};

// ───────────────────────────────────────────────────────────────── Marcas ──

interface BrandPayload {
  name: string;
}

export const brandsImporter: EntityImporter = {
  key: "brands",
  label: "Marcas",
  sheetName: "Marcas",
  fileBase: "marcas",
  description: "Cada fila es una marca. Las que ya existan (mismo nombre) se omiten.",
  templateHeaders: ["Nombre"],
  templateExample: ["Caterpillar"],
  previewColumns: ["Nombre"],

  async analyze(rows: RawRow[]): Promise<AnalyzedRow[]> {
    const existing = await listBrands();
    const seen = new Set(existing.map((b) => b.name.trim().toLowerCase()));
    const inFile = new Set<string>();

    return rows.map((raw, i) => {
      const g = rowGetter(raw);
      const name = text(g("Nombre", "Marca"));
      const display = [name || "—"];

      if (!name) return makeRow(i, display, "error", "Falta el nombre");
      const key = name.toLowerCase();
      if (seen.has(key)) return makeRow(i, display, "duplicate", "Ya existe una marca con ese nombre");
      if (inFile.has(key)) return makeRow(i, display, "duplicate", "Repetida en el archivo");
      inFile.add(key);

      const payload: BrandPayload = { name };
      return makeRow(i, display, "new", undefined, payload);
    });
  },

  async commit(rows: AnalyzedRow[]): Promise<ImportResult> {
    const news = rows.filter((r) => r.status === "new");
    let inserted = 0;
    for (const r of news) {
      await createBrand(r.payload as BrandPayload);
      inserted++;
    }
    return { inserted, ...tally(rows) };
  },
};

// ─────────────────────────────────────────────────────────── Proveedores ──

interface SupplierPayload {
  name: string;
  personType: "natural" | "juridica";
  docType: "nit" | "cc";
  docNumber: string | null;
  verificationDigit: string | null;
  address: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  logo: string | null;
  categoryNames: string[];
}

export const suppliersImporter: EntityImporter = {
  key: "suppliers",
  label: "Proveedores",
  sheetName: "Proveedores",
  fileBase: "proveedores",
  description:
    "Cada fila es un proveedor. Tipo de persona: Natural/Jurídica · Documento: NIT/Cédula. " +
    "El dígito de verificación del NIT se calcula solo. En Categorías escribe los nombres separados " +
    "por coma (se crean si no existen). Los nombres de proveedor repetidos se omiten.",
  templateHeaders: [
    "Nombre",
    "Tipo de persona",
    "Tipo de documento",
    "Número de documento",
    "Dirección",
    "Teléfono",
    "Celular",
    "Correo",
    "Categorías",
  ],
  templateExample: [
    "Repuestos Andinos S.A.S",
    "Jurídica",
    "NIT",
    "900123456",
    "Bogotá, Cra 10 #20-30",
    "6014567890",
    "3001234567",
    "ventas@andinos.com",
    "Filtros, Lubricantes",
  ],
  previewColumns: ["Nombre", "Documento", "Teléfono", "Correo"],

  async analyze(rows: RawRow[]): Promise<AnalyzedRow[]> {
    const existing = await listSuppliers();
    const seen = new Set(existing.map((s) => s.name.trim().toLowerCase()));
    const inFile = new Set<string>();

    return rows.map((raw, i) => {
      const g = rowGetter(raw);
      const name = text(g("Nombre", "Razón social", "Nombre o razón social"));

      const personRaw = text(g("Tipo de persona", "Persona")).toLowerCase();
      const personType: "natural" | "juridica" = personRaw.startsWith("nat") ? "natural" : "juridica";

      const docRaw = text(g("Tipo de documento", "Documento")).toLowerCase();
      const docType: "nit" | "cc" = docRaw.startsWith("c") ? "cc" : "nit";

      const docNumber = digits(g("Número de documento", "Numero de documento", "NIT", "Cédula", "Documento"));
      const address = text(g("Dirección"));
      const phone = digits(g("Teléfono", "Telefono"));
      const mobile = digits(g("Celular", "Móvil", "Movil"));
      const email = text(g("Correo", "Email", "Correo electrónico"));
      const categoryNames = splitList(text(g("Categorías", "Categorias", "Categorías que vende")));

      const docLabel = docNumber ? `${docType === "nit" ? "NIT" : "C.C."} ${docNumber}` : "—";
      const display = [name || "—", docLabel, phone || mobile || "—", email || "—"];

      if (!name) return makeRow(i, display, "error", "Falta el nombre o razón social");
      if (phone && !/^\d{6,10}$/.test(phone)) return makeRow(i, display, "error", "Teléfono inválido (6 a 10 dígitos)");
      if (mobile && !/^\d{10}$/.test(mobile)) return makeRow(i, display, "error", "Celular inválido (10 dígitos)");
      if (email && !EMAIL_RE.test(email)) return makeRow(i, display, "error", "Correo con formato inválido");

      const key = name.toLowerCase();
      if (seen.has(key)) return makeRow(i, display, "duplicate", "Ya existe un proveedor con ese nombre");
      if (inFile.has(key)) return makeRow(i, display, "duplicate", "Repetido en el archivo");
      inFile.add(key);

      const dv = docType === "nit" && docNumber ? nitVerificationDigit(docNumber) : null;
      const payload: SupplierPayload = {
        name,
        personType,
        docType,
        docNumber: docNumber || null,
        verificationDigit: dv != null ? String(dv) : null,
        address: address || null,
        phone: phone || null,
        mobile: mobile || null,
        email: email || null,
        logo: null,
        categoryNames,
      };
      return makeRow(i, display, "new", undefined, payload);
    });
  },

  async commit(rows: AnalyzedRow[]): Promise<ImportResult> {
    const news = rows.filter((r) => r.status === "new");

    const cats = await listCategories();
    const catMap = new Map(cats.map((c) => [c.name.trim().toLowerCase(), c.id]));
    let createdCategories = 0;
    const ensureCategory = async (name: string): Promise<number> => {
      const key = name.toLowerCase();
      const found = catMap.get(key);
      if (found != null) return found;
      const row = await createCategory({ name, description: null });
      catMap.set(key, row.id);
      createdCategories++;
      return row.id;
    };

    let inserted = 0;
    for (const r of news) {
      const { categoryNames, ...supplierData } = r.payload as SupplierPayload;
      const saved = await createSupplier(supplierData);
      if (categoryNames.length > 0) {
        const ids: number[] = [];
        for (const name of categoryNames) ids.push(await ensureCategory(name));
        await setSupplierCategories(saved.id, ids);
      }
      inserted++;
    }
    return { inserted, ...tally(rows), createdCategories };
  },
};

// ──────────────────────────────────────────────────────────── Productos ──

interface ProductPayload {
  name: string;
  description: string | null;
  categoryName: string;
  brandName: string;
  supplierName: string;
  price: number;
  discountPercent: number;
  cost: number;
  quantity: number;
  minStock: number;
  unit: string;
  shelfLocation: string;
  entryDate: string | null;
  barcode: string;
  internalCode: string;
}

export const productsImporter: EntityImporter = {
  key: "products",
  label: "Productos",
  sheetName: "Productos",
  fileBase: "productos",
  description:
    "Cada fila es un producto. La categoría, marca y proveedor se vinculan por nombre y " +
    "se crean automáticamente si no existen. El código se genera solo (INV-00000) si lo dejas vacío. " +
    "La unidad puede ser Unidad, Metros, Centímetros, Kilogramos, Gramos o Litros y la cantidad admite decimales. " +
    "El descuento es un porcentaje (0 a 100). Se omiten productos repetidos (mismo código o, si no tiene, mismo nombre).",
  templateHeaders: [
    "Código",
    "Nombre",
    "Descripción",
    "Categoría",
    "Marca",
    "Proveedor",
    "Precio de venta",
    "Descuento (%)",
    "Costo",
    "Cantidad",
    "Unidad",
    "Stock mínimo",
    "Ubicación",
    "Fecha de ingreso",
    "Código de barras",
  ],
  templateExample: [
    "F-1023",
    "Filtro de aceite hidráulico",
    "Filtro de aceite para sistema hidráulico de excavadora",
    "Filtros",
    "Caterpillar",
    "Repuestos Andinos S.A.S",
    85000,
    0,
    52000,
    12,
    "Unidad",
    4,
    "A-01",
    "2026-06-20",
    "7701234567890",
  ],
  previewColumns: ["Nombre", "Descripción", "Categoría", "Marca", "Cantidad", "Precio"],

  async analyze(rows: RawRow[]): Promise<AnalyzedRow[]> {
    const products = await listProducts();
    const existingInternal = new Set(
      products.filter((p) => p.internalCode).map((p) => p.internalCode!.trim().toLowerCase()),
    );
    const existingNames = new Set(products.map((p) => p.name.trim().toLowerCase()));
    const inFile = new Set<string>();

    return rows.map((raw, i) => {
      const g = rowGetter(raw);
      const name = text(g("Nombre", "Producto"));
      const description = text(g("Descripción", "Descripcion"));
      const categoryName = text(g("Categoría"));
      const brandName = text(g("Marca"));
      const supplierName = text(g("Proveedor"));
      const internalCode = text(g("Código", "Codigo", "Código interno", "Código manual"));

      const price = parseAmount(g("Precio de venta", "Precio"));
      const discount = parseAmount(g("Descuento (%)", "Descuento", "Descuento %"));
      const cost = parseAmount(g("Costo"));
      const quantity = parseAmount(g("Cantidad"));
      const minStock = parseAmount(g("Stock mínimo", "Stock minimo", "Mínimo"));
      const unit = parseUnit(text(g("Unidad", "Unidad de medida")));

      const display = [
        name || "—",
        description || "—",
        categoryName || "—",
        brandName || "—",
        String(quantity.value),
        formatCop(price.value),
      ];

      if (!name) return makeRow(i, display, "error", "Falta el nombre");
      if (!price.ok) return makeRow(i, display, "error", "Precio de venta inválido");
      if (!discount.ok || discount.value < 0 || discount.value > 100)
        return makeRow(i, display, "error", "Descuento inválido (0 a 100)");
      if (!cost.ok) return makeRow(i, display, "error", "Costo inválido");
      if (!quantity.ok) return makeRow(i, display, "error", "Cantidad inválida");
      if (!minStock.ok) return makeRow(i, display, "error", "Stock mínimo inválido");

      if (internalCode && existingInternal.has(internalCode.toLowerCase()))
        return makeRow(i, display, "duplicate", "Ya existe un producto con ese código");
      if (!internalCode && existingNames.has(name.toLowerCase()))
        return makeRow(i, display, "duplicate", "Ya existe un producto con ese nombre");
      // Dentro del archivo: si hay código se compara por código; si no, por nombre.
      const fileKey = internalCode ? `c:${internalCode.toLowerCase()}` : `n:${name.toLowerCase()}`;
      if (inFile.has(fileKey)) return makeRow(i, display, "duplicate", "Repetido en el archivo");
      inFile.add(fileKey);

      const payload: ProductPayload = {
        name,
        description: description || null,
        categoryName,
        brandName,
        supplierName,
        price: price.value,
        discountPercent: discount.value,
        cost: cost.value,
        quantity: quantity.value,
        minStock: minStock.value,
        unit,
        shelfLocation: text(g("Ubicación", "Estante", "Ubicación por estante")),
        entryDate: parseDateValue(g("Fecha de ingreso", "Fecha")),
        barcode: text(g("Código de barras", "Código de barra", "Barcode")),
        internalCode,
      };
      return makeRow(i, display, "new", undefined, payload);
    });
  },

  async commit(rows: AnalyzedRow[]): Promise<ImportResult> {
    const news = rows.filter((r) => r.status === "new");

    const [cats, brs, sups] = await Promise.all([listCategories(), listBrands(), listSuppliers()]);
    const catMap = new Map(cats.map((c) => [c.name.trim().toLowerCase(), c.id]));
    const brandMap = new Map(brs.map((b) => [b.name.trim().toLowerCase(), b.id]));
    const supMap = new Map(sups.map((s) => [s.name.trim().toLowerCase(), s.id]));

    let createdCategories = 0;
    let createdBrands = 0;
    let createdSuppliers = 0;

    const ensureCategory = async (name: string): Promise<number | null> => {
      if (!name) return null;
      const key = name.toLowerCase();
      const found = catMap.get(key);
      if (found != null) return found;
      const row = await createCategory({ name, description: null });
      catMap.set(key, row.id);
      createdCategories++;
      return row.id;
    };
    const ensureBrand = async (name: string): Promise<number | null> => {
      if (!name) return null;
      const key = name.toLowerCase();
      const found = brandMap.get(key);
      if (found != null) return found;
      const row = await createBrand({ name });
      brandMap.set(key, row.id);
      createdBrands++;
      return row.id;
    };
    const ensureSupplier = async (name: string): Promise<number | null> => {
      if (!name) return null;
      const key = name.toLowerCase();
      const found = supMap.get(key);
      if (found != null) return found;
      const row = await createSupplier({ name });
      supMap.set(key, row.id);
      createdSuppliers++;
      return row.id;
    };

    let inserted = 0;
    for (const r of news) {
      const p = r.payload as ProductPayload;
      const [categoryId, brandId, supplierId] = await Promise.all([
        ensureCategory(p.categoryName),
        ensureBrand(p.brandName),
        ensureSupplier(p.supplierName),
      ]);
      const product: NewProduct = {
        name: p.name,
        description: p.description,
        brandId,
        categoryId,
        supplierId,
        price: p.price,
        discountPercent: p.discountPercent,
        // Un descuento importado (%) queda activo si es mayor a 0.
        discountActive: p.discountPercent > 0,
        discountType: "percent",
        cost: p.cost,
        quantity: p.quantity,
        minStock: p.minStock,
        unit: p.unit,
        shelfLocation: p.shelfLocation || null,
        entryDate: p.entryDate,
        barcode: p.barcode || null,
        internalCode: p.internalCode || null,
      };
      await createProduct(product);
      inserted++;
    }

    return { inserted, ...tally(rows), createdCategories, createdBrands, createdSuppliers };
  },
};

function formatCop(n: number): string {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
}

export const importers = {
  products: productsImporter,
  categories: categoriesImporter,
  brands: brandsImporter,
  suppliers: suppliersImporter,
};

/**
 * Orden de importación de la plantilla combinada. Las dependencias van primero
 * (categorías, marcas y proveedores) para que los productos se vinculen con las
 * filas recién creadas en lugar de duplicarlas.
 */
export const combinedImporters: EntityImporter[] = [
  categoriesImporter,
  brandsImporter,
  suppliersImporter,
  productsImporter,
];
