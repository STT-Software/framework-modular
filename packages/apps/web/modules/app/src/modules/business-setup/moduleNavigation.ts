import { isModuleAvailable } from "@/config/moduleAvailability";
import { agendamientoOperationPath, agendamientoSetupPath } from "@/modules/agendamiento/public";
import { turnosSetupPath } from "@/modules/turnos";

type ConfigurableId = "turnos" | "pedidos" | "agendamiento";

export const isConfigurableModule = (id: string): id is ConfigurableId =>
  isModuleAvailable(id) && (id === "turnos" || id === "pedidos" || id === "agendamiento");

export const operationPath = (businessId: string, moduleId: string) =>
  moduleId === "agendamiento" ? agendamientoOperationPath(businessId) : `/business/app/${businessId}/${moduleId}/dashboard`;

export const hasModuleConfiguration = <T extends { id: string }>(module: T): module is T & { id: ConfigurableId } =>
  isConfigurableModule(module.id);

export const moduleConfigurationPath = (businessId: string, moduleId: ConfigurableId, ready: boolean) => {
  if (moduleId === "agendamiento") return agendamientoSetupPath(businessId, ready);
  if (moduleId === "turnos") return turnosSetupPath(businessId, ready ? "review" : undefined);
  return `/business/pedidos/${businessId}/${ready ? "review" : "profile"}`;
};
