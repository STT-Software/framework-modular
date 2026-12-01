import type { Configuration } from './configuration';

export abstract class AgendamientoRepository {
  abstract find(businessId: string): Promise<Configuration | null>;
  abstract save(businessId: string, expectedRevision: number, configuration: Configuration): Promise<void>;
}
