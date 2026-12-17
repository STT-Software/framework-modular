import { Injectable } from '@nestjs/common';
import { UpcomingAppointments } from '../../agendamiento/public';
import { conversationPhone } from '../domain/conversation-operations';
import { ConversationNotFoundError } from '../domain/errors';
import { PipelineAppointmentsRepository } from '../domain/pipeline-appointments';
import { PedidosOperationService, type PedidosOperationCaller } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';

type Change = { opportunityId: string; appointmentId: string; linked: boolean };

@Injectable()
export class PipelineAppointmentsService {
  constructor(
    private readonly operation: PedidosOperationService,
    private readonly repository: PipelineAppointmentsRepository,
    private readonly agenda: UpcomingAppointments,
    private readonly writes: PedidosWrites,
  ) {}

  async list(caller: PedidosOperationCaller) {
    await this.operation.requireConversationAccess(caller);
    return this.snapshot(caller);
  }

  setLink(caller: PedidosOperationCaller, change: Change) {
    return this.writes.run(caller.businessId, async () => {
      const { actor } = await this.operation.requireConversationAccess(caller);
      return this.snapshot(caller, { ...change, actorId: actor.id });
    });
  }

  private async snapshot(caller: PedidosOperationCaller, change?: Change & { actorId: string }) {
    const { businessId } = caller;
    const contacts = await this.repository.openContacts(businessId);
    const opportunities = new Map<string, string[]>();
    for (const { phone, opportunityId } of contacts) {
      const ids = opportunities.get(phone) ?? [];
      ids.push(opportunityId);
      opportunities.set(phone, ids);
    }

    const phones = new Set<string>();
    for (const phone of opportunities.keys()) {
      phones.add(phone.slice(1));
      if (/^\+573\d{9}$/.test(phone)) phones.add(phone.slice(3));
    }
    const visible = await this.agenda.upcomingForContacts(caller, phones);
    const appointments = visible?.map(item => ({ ...item, phone: conversationPhone(item.phone) }));
    if (change) {
      const { opportunityId, appointmentId, linked, actorId } = change;
      const selected = appointments?.find(item => item.id === appointmentId);
      // Never distinguish missing appointments from inaccessible ones or mismatched contacts.
      if (!selected || !opportunities.get(selected.phone)?.includes(opportunityId)) throw new ConversationNotFoundError();
      await this.repository.setLink({ businessId, opportunityId, appointmentId }, linked, actorId);
    }
    if (!appointments) return { appointments: null };
    const links = await this.repository.links(businessId, appointments.map(item => item.id));
    const keys = new Set(links.map(link => link.opportunityId + ':' + link.appointmentId));
    return {
      appointments: appointments.flatMap(({ phone, ...item }) =>
        (opportunities.get(phone) ?? []).map(opportunityId => ({
          ...item, opportunityId, linked: keys.has(opportunityId + ':' + item.id),
        }))),
    };
  }
}
