import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Schema } from 'mongoose';
import type { Conversation } from '../domain/conversation';
import { PipelineAppointmentsRepository, type AppointmentLink } from '../domain/pipeline-appointments';
import { CONVERSATION_MODEL } from './pedidos-conversation.schema';

export const LINK_MODEL = 'PedidosAppointmentLink';
export type LinkRecord = AppointmentLink & { actorId: string; linkedAt: Date };
export const LinkSchema = new Schema<LinkRecord>({
  businessId: { type: String, required: true },
  opportunityId: { type: String, required: true },
  appointmentId: { type: String, required: true },
  actorId: { type: String, required: true },
  linkedAt: { type: Date, required: true },
}, { collection: 'pedidos_appointment_links', versionKey: false, strict: 'throw' });
LinkSchema.index({ businessId: 1, appointmentId: 1, opportunityId: 1 }, { unique: true });

@Injectable()
export class MongoPipelineAppointmentsRepository extends PipelineAppointmentsRepository {
  constructor(
    @InjectModel(CONVERSATION_MODEL) private readonly threads: Model<Conversation>,
    @InjectModel(LINK_MODEL) private readonly records: Model<LinkRecord>,
  ) { super(); }

  async openContacts(businessId: string) {
    const rows = await this.threads.find({ businessId, 'opportunities.outcome': 'open' }, {
      _id: 0, normalizedPhone: 1, 'opportunities.id': 1, 'opportunities.outcome': 1,
    }).lean<{ normalizedPhone: string; opportunities?: { id: string; outcome: string }[] }[]>();
    return rows.flatMap(row => (row.opportunities ?? [])
      .filter(sale => sale.outcome === 'open')
      .map(sale => ({ opportunityId: sale.id, phone: row.normalizedPhone })));
  }

  async links(businessId: string, appointmentIds: string[]) {
    if (!appointmentIds.length) return [];
    return this.records.find({ businessId, appointmentId: { $in: appointmentIds } }).lean();
  }

  async setLink(key: AppointmentLink, linked: boolean, actorId: string) {
    if (linked) {
      await this.records.updateOne(key, { $setOnInsert: { actorId, linkedAt: new Date() } }, { upsert: true });
    } else {
      await this.records.deleteOne(key);
    }
  }
}
