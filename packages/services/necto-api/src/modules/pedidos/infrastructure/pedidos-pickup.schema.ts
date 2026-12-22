import { Schema } from 'mongoose';
import { PICKUP_SLOTS, PICKUP_STATUSES, WEEKDAYS, type Pickup, type RecurringPickup } from '../domain/pickup';

export const PICKUP_MODEL = 'PedidosPickup';
export const SCHEDULE_MODEL = 'PedidosPickupSchedule';

export interface StoredPickup extends Pickup {
  idempotencyKey?: string;
  fingerprint?: string;
}

const text = { type: String, required: true };
const common = {
  id: text,
  businessId: text,
  carrier: text,
  warehouse: text,
  packages: { type: Number, required: true },
  createdAt: { type: Date, required: true },
  updatedAt: { type: Date, required: true },
};

export const PickupSchema = new Schema<StoredPickup>({
  ...common,
  code: text,
  kind: { ...text, enum: ['occasional'] },
  date: text,
  timeSlot: text,
  dispatcher: text,
  status: { ...text, enum: PICKUP_STATUSES },
  statusNote: String,
  updatedBy: String,
  createdBy: text,
  idempotencyKey: { type: String, select: false },
  fingerprint: { type: String, select: false },
}, { collection: 'pedidos_pickups', versionKey: false });

PickupSchema.index({ businessId: 1, id: 1 }, { unique: true });
PickupSchema.index({ businessId: 1, code: 1 }, { unique: true });
PickupSchema.index({ businessId: 1, createdAt: -1 });
PickupSchema.index(
  { businessId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const PickupScheduleSchema = new Schema<RecurringPickup>({
  ...common,
  days: [{ type: String, enum: WEEKDAYS }],
  address: text,
  dispatcherFirstName: text,
  dispatcherLastName: text,
  slot: { ...text, enum: PICKUP_SLOTS },
  notes: { type: String, default: '' },
  enabled: { type: Boolean, required: true },
  updatedBy: text,
}, { collection: 'pedidos_pickup_schedules', versionKey: false });

PickupScheduleSchema.index({ businessId: 1, id: 1 }, { unique: true });
PickupScheduleSchema.index({ businessId: 1, createdAt: -1 });
