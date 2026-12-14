import { TURNOS_MODULE_ID, type TurnosBaseSetup } from '../../turnos/public';
import type { ModuleSetupStatus } from '../domain/module-setup-status';
import type { ModuleSetupStatusRegistry } from './module-setup-status.registry';

export async function readModuleStatus(
  registry: ModuleSetupStatusRegistry,
  turnos: TurnosBaseSetup,
  moduleId: string,
  businessId: string,
): Promise<ModuleSetupStatus | null> {
  if (moduleId !== TURNOS_MODULE_ID) return registry.statusOf(moduleId, businessId);
  const { ready, queueCount, operatorCount } = await turnos.statusOf(businessId);
  return { ready, summary: { queueCount, operatorCount } };
}
