import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Schema, type Model } from 'mongoose';
import type { WhatsAppContact } from '../domain/channel';
import {
  applyPermission, assertPermissionReplay, type PermissionChange, type PermissionEntry, type PermissionEvent,
  permissionEvent, permissionScope, permissionsOf, type PermissionState, WhatsAppPermissionStore,
} from '../domain/permission-store';

export const PERMISSIONS = 'WhatsAppPermission';
export const PERMISSION_EVENTS = 'WhatsAppPermissionEvent';

type PermissionRow = PermissionState & { _id: string; businessId: string };
type EventRow = Omit<PermissionEvent, 'version'> & { _id: string; recordedAt: Date };

const entrySchema = new Schema<PermissionEntry>({
  status: { type: String, required: true, enum: ['granted', 'revoked'] },
  at: { type: Date, required: true },
  source: { type: String, required: true },
  version: { type: String, required: true },
}, { _id: false, versionKey: false });

// The unique _id indexes address the contact scope and the source reference within that scope.
export const PermissionSchema = new Schema<PermissionRow>({
  _id: { type: String, required: true },
  businessId: { type: String, required: true, index: true },
  lastGlobalAt: { type: Date, default: null },
  turnos: entrySchema,
  pedidos: entrySchema,
}, { collection: 'whatsapp_permissions', versionKey: false });

export const PermissionEventSchema = new Schema<EventRow>({
  _id: { type: String, required: true },
  businessId: { type: String, required: true },
  scope: { type: String, required: true },
  purpose: { type: String, required: true },
  decision: { type: String, required: true },
  source: { type: String, required: true },
  at: { type: Date, required: true },
  recordedAt: { type: Date, default: Date.now },
}, { collection: 'whatsapp_permission_events', versionKey: false });
PermissionEventSchema.index({ businessId: 1, scope: 1, at: -1 });

@Injectable()
export class MongoWhatsAppPermissionStore extends WhatsAppPermissionStore implements OnModuleInit {
  constructor(
    @InjectModel(PERMISSIONS) private readonly permissions: Model<PermissionRow>,
    @InjectModel(PERMISSION_EVENTS) private readonly events: Model<EventRow>,
  ) { super(); }

  async onModuleInit() {
    await Promise.all([this.permissions.init(), this.events.init()]);
  }

  async find(businessId: string, recipient: WhatsAppContact) {
    const scope = permissionScope(businessId, recipient);
    return permissionsOf(await this.permissions.findOne({ _id: scope, businessId }).lean<PermissionRow | null>());
  }

  async record(change: PermissionChange) {
    const event = permissionEvent(change);
    const commit = () => this.permissions.db.transaction(async session => {
      const prior = await this.events.findById(event.version).session(session).lean<EventRow | null>();
      if (prior) assertPermissionReplay(prior, event);
      const filter = { _id: event.scope, businessId: event.businessId };
      const current = await this.permissions.findOne(filter).session(session).lean<PermissionRow | null>();
      if (prior) return permissionsOf(current);

      const { version, ...evidence } = event;
      await this.events.create([{ _id: version, ...evidence }], { session });
      const next = applyPermission(current, event);
      await this.permissions.replaceOne(filter, { ...filter, ...next }, { session, upsert: true });
      return permissionsOf(next);
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });

    try {
      return await commit();
    } catch (error) {
      // Concurrent first inserts can yield E11000 without the driver's transient transaction label.
      if (!(error instanceof Error && 'code' in error && error.code === 11000)) throw error;
      return commit();
    }
  }
}
