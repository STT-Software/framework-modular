import type { Pickup, RecurringPickup, RecurringPickupInput } from './pickup';

export interface PickupList {
  pickups: Pickup[];
  schedules: RecurringPickup[];
}

export interface PickupRequest {
  key: string;
  fingerprint: string;
}

export type ScheduleUpdate = (RecurringPickupInput | { enabled: boolean }) & Pick<RecurringPickup, 'updatedBy' | 'updatedAt'>;

export abstract class PedidosPickupRepository {
  abstract list(businessId: string): Promise<PickupList>;
  abstract nextCode(businessId: string): Promise<string>;
  abstract replay(businessId: string, request: PickupRequest): Promise<Pickup | null>;
  abstract insert(pickup: Pickup, request?: PickupRequest): Promise<Pickup>;
  abstract findById(businessId: string, id: string): Promise<Pickup | null>;
  abstract updateStatus(current: Pickup, next: Pickup): Promise<Pickup | null>;
  abstract insertSchedule(schedule: RecurringPickup): Promise<RecurringPickup>;
  abstract updateSchedule(businessId: string, id: string, update: ScheduleUpdate): Promise<RecurringPickup | null>;
}
