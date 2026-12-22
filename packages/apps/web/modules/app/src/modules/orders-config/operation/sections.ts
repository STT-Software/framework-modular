import { BellIcon, ChartBarIcon, ChatBubbleLeftIcon, ClipboardDocumentListIcon, CubeIcon, TruckIcon, UsersIcon } from "@heroicons/react/24/outline";
import type { OrderOperatorStage } from "../types";

export const salesSections = [
  { id: "orders", name: "Pedidos", group: "Operación", Icon: ClipboardDocumentListIcon },
  { id: "incidents", name: "Novedades de entrega", group: "Operación", Icon: BellIcon },
  { id: "carriers", name: "Envíos y recolecciones", group: "Operación", Icon: TruckIcon },
  { id: "conversations", name: "Conversaciones", group: "Operación", Icon: ChatBubbleLeftIcon },
  { id: "catalog", name: "Catálogo", group: "Comercial", Icon: CubeIcon },
  { id: "analytics", name: "Analítica", group: "Comercial", Icon: ChartBarIcon },
  { id: "operators", name: "Operadores", group: "Administración", Icon: UsersIcon },
] as const;

export type SalesSection = (typeof salesSections)[number]["id"];
export type PedidosOperationSectionId = "dashboard" | SalesSection;

export function canAccessPedidosSection(
  section: PedidosOperationSectionId,
  isAdmin: boolean,
  stages: readonly OrderOperatorStage[],
): boolean {
  switch (section) {
    case "dashboard":
    case "orders":
      return true;
    case "incidents":
      return isAdmin || stages.includes("confirmation") || stages.includes("dispatch");
    case "carriers":
      return isAdmin || stages.includes("dispatch");
    case "conversations":
      return isAdmin || stages.includes("confirmation");
    case "catalog":
    case "analytics":
    case "operators":
      return isAdmin;
  }
}
