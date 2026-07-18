import { LayoutDashboard, Package, Cpu, ArrowLeftRight, Wrench, Tags, Tag, Truck, DatabaseBackup, Settings, type LucideIcon } from "lucide-preact";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Solo visible para usuarios con rol admin. */
  adminOnly?: boolean;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventario", label: "Inventario", icon: Package },
  { href: "/electronica", label: "Electrónica", icon: Cpu },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/remanufacturados", label: "Remanufacturados", icon: Wrench },
  { href: "/categorias", label: "Categorías", icon: Tags },
  { href: "/marcas", label: "Marcas", icon: Tag },
  { href: "/proveedores", label: "Proveedores", icon: Truck },
  { href: "/respaldos", label: "Respaldos", icon: DatabaseBackup },
  { href: "/configuracion", label: "Configuración", icon: Settings, adminOnly: true },
];
