import { agendamientoSetupPath } from "@/modules/agendamiento/public";

type ConfigurableId = "turnos" | "pedidos" | "agendamiento";

export const hasModuleOperation = (id: string): id is "turnos" | "pedidos" =>
  id === "turnos" || id === "pedidos";

export const isConfigurableModule = (id: string): id is ConfigurableId =>
  hasModuleOperation(id) || id === "agendamiento";

export const hasModuleConfiguration = <T extends { id: string }>(module: T): module is T & { id: ConfigurableId } =>
  isConfigurableModule(module.id);

export const moduleConfigurationPath = (businessId: string, moduleId: ConfigurableId, ready: boolean) =>
  moduleId === "agendamiento"
    ? agendamientoSetupPath(businessId, ready)
    : `/business/${moduleId}/${businessId}/${ready ? "review" : "profile"}`;
