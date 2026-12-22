import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PedidosIdempotencyConflictError } from '../domain/errors';
import { PedidosPickupRepository, type PickupRequest, type ScheduleUpdate } from '../domain/pedidos-pickup.repository';
import type { Pickup, RecurringPickup } from '../domain/pickup';
import { PedidosOrderCounterRecord } from './pedidos-order.schema';
import { PICKUP_MODEL, SCHEDULE_MODEL, type StoredPickup } from './pedidos-pickup.schema';

@Injectable()
export class MongoPedidosPickupRepository extends PedidosPickupRepository implements OnModuleInit {
  constructor(
    @InjectModel(PICKUP_MODEL) private readonly pickups: Model<StoredPickup>,
    @InjectModel(SCHEDULE_MODEL) private readonly schedules: Model<RecurringPickup>,
    @InjectModel(PedidosOrderCounterRecord.name) private readonly counters: Model<PedidosOrderCounterRecord>,
  ) {
    super();
  }

  async onModuleInit() {
    await Promise.all([this.pickups.init(), this.schedules.init(), this.counters.init()]);
  }

  async list(businessId: string) {
    const [pickups, schedules] = await Promise.all([
      this.pickups.find({ businessId }, { _id: 0 }).sort({ createdAt: -1 }).lean<Pickup[]>(),
      this.schedules.find({ businessId }, { _id: 0 }).sort({ createdAt: -1 }).lean<RecurringPickup[]>(),
    ]);
    return { pickups, schedules };
  }

  async nextCode(businessId: string) {
    const counter = await this.counters.findOneAndUpdate(
      { businessId, kind: 'pickup' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    ).orFail();
    return `REC-${String(counter.seq).padStart(3, '0')}`;
  }

  async replay(businessId: string, request: PickupRequest) {
    const stored = await this.pickups.findOne({ businessId, idempotencyKey: request.key })
      .select('-_id +fingerprint').lean<StoredPickup>();
    if (!stored) return null;
    const { fingerprint, ...pickup } = stored;
    if (fingerprint !== request.fingerprint) throw new PedidosIdempotencyConflictError();
    return pickup;
  }

  async insert(pickup: Pickup, request?: PickupRequest) {
    try {
      await this.pickups.create({ ...pickup, idempotencyKey: request?.key, fingerprint: request?.fingerprint });
      return pickup;
    } catch (error) {
      // Another process may have committed the same key since the initial lookup.
      if (request && error instanceof Error && 'code' in error && error.code === 11000) {
        const existing = await this.replay(pickup.businessId, request);
        if (existing) return existing;
      }
      throw error;
    }
  }

  async findById(businessId: string, id: string) {
    return this.pickups.findOne({ businessId, id }, { _id: 0 }).lean<Pickup | null>();
  }

  async updateStatus(current: Pickup, next: Pickup) {
    const { businessId, id, status, updatedAt } = current;
    const fields = { status: next.status, updatedBy: next.updatedBy, updatedAt: next.updatedAt };
    return this.pickups.findOneAndUpdate(
      { businessId, id, status, updatedAt },
      next.statusNote
        ? { $set: { ...fields, statusNote: next.statusNote } }
        : { $set: fields, $unset: { statusNote: 1 } },
      { returnDocument: 'after', runValidators: true },
    ).select('-_id').lean<Pickup | null>();
  }

  async insertSchedule(schedule: RecurringPickup) {
    await this.schedules.create(schedule);
    return schedule;
  }

  async updateSchedule(businessId: string, id: string, update: ScheduleUpdate) {
    return this.schedules.findOneAndUpdate(
      { businessId, id },
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    ).select('-_id').lean<RecurringPickup | null>();
  }
}
