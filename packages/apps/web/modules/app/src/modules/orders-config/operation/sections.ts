import type { OrderOperatorStage } from "../types";

export const salesSections = [
  { id: "orders", name: "Gestión de pedidos", icon: "tickets" },
  { id: "incidents", name: "Gestión de novedades", icon: "bell" },
  { id: "carriers", name: "Transportadoras", icon: "queue" },
  { id: "catalog", name: "Catálogo", icon: "grid" },
  { id: "conversations", name: "Conversaciones", icon: "message" },
  { id: "analytics", name: "Analítica", icon: "activity" },
  { id: "operators", name: "Operadores", icon: "users" },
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
