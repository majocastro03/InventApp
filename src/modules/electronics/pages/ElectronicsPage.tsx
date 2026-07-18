import { ProductsScreen } from "@/modules/products/pages/ProductsPage";

/** Inventario independiente de productos de electrónica. */
export function ElectronicsPage() {
  return <ProductsScreen inventory="electronica" />;
}
