import { LayoutDashboard, Package, ArrowLeftRight, Tags, Tag, Truck, type LucideIcon } from "lucide-preact";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventario", label: "Inventario", icon: Package },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/categorias", label: "Categorías", icon: Tags },
  { href: "/marcas", label: "Marcas", icon: Tag },
  { href: "/proveedores", label: "Proveedores", icon: Truck },
];
