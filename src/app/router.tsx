import { LocationProvider, Router, Route } from "preact-iso";
import { PackageX } from "lucide-preact";
import { AppShell } from "@/shared/layouts/AppShell";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { DashboardPage } from "@/modules/dashboard/pages/DashboardPage";
import { ProductsPage } from "@/modules/products/pages/ProductsPage";
import { ElectronicsPage } from "@/modules/electronics/pages/ElectronicsPage";
import { MovementsPage } from "@/modules/inventory-movements/pages/MovementsPage";
import { CategoriesPage } from "@/modules/categories/pages/CategoriesPage";
import { BrandsPage } from "@/modules/brands/pages/BrandsPage";
import { SuppliersPage } from "@/modules/suppliers/pages/SuppliersPage";
import { RemanufacturesPage } from "@/modules/remanufactures/pages/RemanufacturesPage";
import { RespaldosPage } from "@/modules/backups/pages/RespaldosPage";
import { SettingsPage } from "@/modules/settings/pages/SettingsPage";
import { LoginPage } from "@/modules/auth/pages/LoginPage";
import { useAuth } from "@/shared/auth/AuthContext";

function NotFound() {
  return <EmptyState icon={PackageX} title="Página no encontrada" description="La ruta solicitada no existe." />;
}

/** Solo admins pueden ver Configuración; el resto ve un aviso de acceso restringido. */
function AdminSettings() {
  const { user } = useAuth();
  if (user?.role !== "admin") {
    return <EmptyState icon={PackageX} title="Acceso restringido" description="Solo los administradores pueden ver la configuración de la empresa." />;
  }
  return <SettingsPage />;
}

export function AppRouter() {
  const { ready, user } = useAuth();
  if (!ready) return null;
  if (!user) return <LoginPage />;

  return (
    <LocationProvider>
      <AppShell>
        <Router>
          <Route path="/" component={DashboardPage} />
          <Route path="/inventario" component={ProductsPage} />
          <Route path="/electronica" component={ElectronicsPage} />
          <Route path="/movimientos" component={MovementsPage} />
          <Route path="/remanufacturados" component={RemanufacturesPage} />
          <Route path="/categorias" component={CategoriesPage} />
          <Route path="/marcas" component={BrandsPage} />
          <Route path="/proveedores" component={SuppliersPage} />
          <Route path="/respaldos" component={RespaldosPage} />
          <Route path="/configuracion" component={AdminSettings} />
          <Route default component={NotFound} />
        </Router>
      </AppShell>
    </LocationProvider>
  );
}
