import { Injectable } from '@nestjs/common';
import { TurnosBaseSetup } from '../../turnos/public';
import {
  BusinessSetupCustomerDirectory, type CustomerBusinessSetup, type CustomerSetupBusiness,
} from '../domain/business-setup-customer-directory';
import { BusinessSetupRepository } from '../domain/business-setup.repository';
import { ModuleSetupStatusRegistry } from './module-setup-status.registry';
import { readModuleStatus } from './read-module-status';

const BUSINESS_BATCH_SIZE = 16;

@Injectable()
export class BusinessSetupCustomerDirectoryService extends BusinessSetupCustomerDirectory {
  constructor(
    private readonly setups: BusinessSetupRepository,
    private readonly registry: ModuleSetupStatusRegistry,
    private readonly turnos: TurnosBaseSetup,
  ) {
    super();
  }

  async listForBusinesses(businesses: readonly CustomerSetupBusiness[]): Promise<CustomerBusinessSetup[]> {
    if (businesses.length === 0) return [];
    const readyBaseIds = new Set(await this.setups.findReadyBusinessIds(businesses.map(({ id }) => id)));
    const states: CustomerBusinessSetup[] = [];
    // Bound the number of module status reads against MongoDB at once.
    for (let offset = 0; offset < businesses.length; offset += BUSINESS_BATCH_SIZE) {
      const batch = businesses.slice(offset, offset + BUSINESS_BATCH_SIZE);
      states.push(...await Promise.all(batch.map(async ({ id, modules }) => {
        const checked = await Promise.all(modules.map(async (module) => ({
          id: module.id,
          status: await readModuleStatus(this.registry, this.turnos, module.id, id),
        })));
        return {
          businessId: id,
          baseReady: readyBaseIds.has(id),
          readyModuleIds: checked.filter(({ status }) => status?.ready).map((module) => module.id),
        };
      })));
    }
    return states;
  }
}
