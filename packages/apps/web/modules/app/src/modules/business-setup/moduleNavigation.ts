import { agendamientoOperationPath, agendamientoSetupPath } from "@/modules/agendamiento/public";

type ConfigurableId = "turnos" | "pedidos" | "agendamiento";

export const isConfigurableModule = (id: string): id is ConfigurableId =>
  id === "turnos" || id === "pedidos" || id === "agendamiento";

export const operationPath = (businessId: string, moduleId: string) =>
  moduleId === "agendamiento" ? agendamientoOperationPath(businessId) : `/business/app/${businessId}/${moduleId}/dashboard`;

export const hasModuleConfiguration = <T extends { id: string }>(module: T): module is T & { id: ConfigurableId } =>
  isConfigurableModule(module.id);

export const moduleConfigurationPath = (businessId: string, moduleId: ConfigurableId, ready: boolean) =>
  moduleId === "agendamiento"
    ? agendamientoSetupPath(businessId, ready)
    : `/business/${moduleId}/${businessId}/${ready ? "review" : "profile"}`;
