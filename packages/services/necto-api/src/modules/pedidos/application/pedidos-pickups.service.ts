import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { InvalidPickupTransitionError, PickupNotFoundError, PickupScheduleNotFoundError } from '../domain/errors';
import { PedidosPickupRepository } from '../domain/pedidos-pickup.repository';
import {
  normalizePickup, normalizeSchedule, transitionPickupStatus, type PickupInput, type PickupStatus, type RecurringPickupInput,
} from '../domain/pickup';
import { fingerprintOf } from './fingerprint';
import { normalizeIdempotencyKey, PedidosOperationService, type PedidosOperationCaller } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';

@Injectable()
export class PedidosPickupsService {
  constructor(
    private readonly operation: PedidosOperationService,
    private readonly repository: PedidosPickupRepository,
    private readonly writes: PedidosWrites,
    private readonly clock: Clock,
  ) {}

  async list(caller: PedidosOperationCaller) {
    await this.operation.requirePickupAccess(caller);
    return this.repository.list(caller.businessId);
  }

  create(caller: PedidosOperationCaller, input: PickupInput, rawKey?: string) {
    const { businessId } = caller;
    return this.writes.run(businessId, async () => {
      const actor = await this.operation.requirePickupAccess(caller);
      const fields = normalizePickup(input);
      const key = normalizeIdempotencyKey(rawKey);
      const request = key ? { key, fingerprint: fingerprintOf(fields) } : undefined;
      if (request) {
        const existing = await this.repository.replay(businessId, request);
        if (existing) return existing;
      }
      const now = this.clock.now();
      return this.repository.insert({
        ...fields,
        businessId,
        id: randomUUID(),
        code: await this.repository.nextCode(businessId),
        status: 'scheduled',
        createdBy: actor.email,
        createdAt: now,
        updatedAt: now,
      }, request);
    });
  }

  updateStatus(caller: PedidosOperationCaller, id: string, status: PickupStatus, note?: string) {
    const { businessId } = caller;
    return this.writes.run(businessId, async () => {
      const actor = await this.operation.requirePickupAccess(caller);
      const current = await this.repository.findById(businessId, id);
      if (!current) throw new PickupNotFoundError();
      const next = transitionPickupStatus(current, status, actor.email, this.clock.now(), note);
      const saved = await this.repository.updateStatus(current, next);
      if (!saved) throw new InvalidPickupTransitionError();
      return saved;
    });
  }

  saveSchedule(caller: PedidosOperationCaller, input: RecurringPickupInput, id?: string) {
    return this.writes.run(caller.businessId, async () => {
      const actor = await this.operation.requirePickupAccess(caller);
      const fields = { ...normalizeSchedule(input), updatedBy: actor.email, updatedAt: this.clock.now() };
      if (id !== undefined) {
        const updated = await this.repository.updateSchedule(caller.businessId, id, fields);
        if (!updated) throw new PickupScheduleNotFoundError();
        return updated;
      }
      return this.repository.insertSchedule({
        ...fields,
        id: randomUUID(),
        businessId: caller.businessId,
        enabled: true,
        createdAt: fields.updatedAt,
      });
    });
  }

  setActive(caller: PedidosOperationCaller, id: string, enabled: boolean) {
    return this.writes.run(caller.businessId, async () => {
      const actor = await this.operation.requirePickupAccess(caller);
      const updated = await this.repository.updateSchedule(caller.businessId, id, {
        enabled, updatedBy: actor.email, updatedAt: this.clock.now(),
      });
      if (!updated) throw new PickupScheduleNotFoundError();
      return updated;
    });
  }
}
