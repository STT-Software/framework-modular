import { PuzzlePieceIcon } from "@heroicons/react/24/outline";
import { integrationsPath } from "@/modules/business-setup/public";
import type { SidebarItem } from "./BusinessSidebar";

export const businessesLink = { to: "/business/access", label: "Negocios" };

export function dashboardNavigation(businessId: string, modulesView: boolean, isAdmin: boolean): SidebarItem[] {
  const home = `/business/app/${businessId}`;
  const items: SidebarItem[] = [
    { ...businessesLink, icon: "building", group: "Mi negocio" },
    { to: home, label: "Resumen", icon: "grid", group: "Mi negocio", current: !modulesView },
    { to: `${home}/modules`, label: "Mis módulos", icon: "grid", group: "Mi negocio", current: modulesView },
  ];
  if (isAdmin) {
    items.push({
      to: integrationsPath(businessId),
      label: "Integraciones",
      group: "Configuración",
      icon: <PuzzlePieceIcon className="size-5" />,
      railShortcut: true,
    });
  }
  return items;
}
