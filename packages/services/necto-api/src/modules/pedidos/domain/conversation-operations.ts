import { randomUUID } from 'node:crypto';
import type { Conversation, ConversationAction, ConversationEventKind, ConversationMessage, InboundMessage } from './conversation';
import { InvalidPedidosDataError } from './errors';

export interface Participant {
  id: string;
  name: string;
}

export function conversationPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (!digits || digits.length > 15) throw new InvalidPedidosDataError({ phone: ['Invalid phone number'] });
  return digits.length === 10 && digits.startsWith('3') ? '+57' + digits : '+' + digits;
}

export function messageText(value: string) {
  if (!value.trim() || value.length > 4096) {
    throw new InvalidPedidosDataError({ text: ['Expected 1 to 4096 characters'] });
  }
  return value.trim();
}

export function newConversation(businessId: string, input: Omit<InboundMessage, 'text'>, now: Date): Conversation {
  return {
    id: randomUUID(), businessId, version: 0, channel: input.channel, normalizedPhone: conversationPhone(input.phone),
    contact: {
      name: input.name?.trim() || 'Cliente', phone: input.phone.trim(), avatarColor: '#475569',
      lid: input.lid?.trim(), address: input.address?.trim(),
    },
    status: 'open', attentionMode: 'bot', assignedOperatorId: null, assignedOperatorName: null,
    aiActive: true, needsAttention: false, unreadCount: 0, starred: false,
    createdAt: now, updatedAt: now, lastActivityAt: now, messages: [], events: [],
    pipelineOverride: null, crmStageOverride: null,
  };
}

export function addEvent(thread: Conversation, kind: ConversationEventKind, text: string, now: Date) {
  thread.events.push({ id: randomUUID(), conversationId: thread.id, kind, text, createdAt: now });
  thread.lastActivityAt = now;
}

export function appendMessage(
  thread: Conversation, now: Date, message: Omit<ConversationMessage, 'id' | 'conversationId' | 'createdAt' | 'read'>,
) {
  thread.messages.push({
    ...message, id: randomUUID(), conversationId: thread.id, createdAt: now, read: message.author !== 'customer',
  });
  if (!message.isInternalNote) thread.lastActivityAt = now;
  if (message.author === 'customer') thread.unreadCount++;
}

export function assignHuman(thread: Conversation, participant: Participant) {
  thread.attentionMode = 'human';
  thread.aiActive = false;
  thread.assignedOperatorId = participant.id;
  thread.assignedOperatorName = participant.name;
  thread.needsAttention = false;
  if (thread.status !== 'closed') thread.status = 'attended';
}

export function applyAction(
  thread: Conversation, input: ConversationAction, actor: Participant, operators: Participant[], now: Date,
) {
  switch (input.action) {
    case 'markRead':
      thread.unreadCount = 0;
      for (const message of thread.messages) message.read = true;
      break;
    case 'markUnread':
      thread.unreadCount ||= 1;
      break;
    case 'toggleStar':
      thread.starred = !thread.starred;
      break;
    case 'requestHuman':
      thread.status = 'waiting';
      thread.needsAttention = true;
      thread.aiActive = false;
      addEvent(thread, 'handoff_requested', 'Se solicitó atención de un asesor humano.', now);
      break;
    case 'takeOver':
      assignHuman(thread, actor);
      thread.unreadCount = 0;
      thread.status = 'attended';
      addEvent(thread, 'taken', `${actor.name} tomó la conversación.`, now);
      break;
    case 'assign': {
      const target = operators.find(operator => operator.id === input.operatorId);
      if (!target) throw new InvalidPedidosDataError({ operatorId: ['Expected a confirmation operator of this business'] });
      assignHuman(thread, target);
      addEvent(thread, 'taken', `Conversación asignada a ${target.name}.`, now);
      break;
    }
    case 'returnToBot':
      thread.attentionMode = 'bot';
      thread.aiActive = true;
      thread.assignedOperatorId = null;
      thread.assignedOperatorName = null;
      thread.needsAttention = false;
      if (thread.status !== 'closed') thread.status = 'open';
      addEvent(thread, 'returned_to_bot', 'Conversación devuelta al asistente.', now);
      break;
    case 'close':
      thread.status = 'closed';
      thread.needsAttention = false;
      thread.unreadCount = 0;
      addEvent(thread, 'closed', `Conversación cerrada por ${actor.name}.`, now);
      break;
    case 'reopen':
      thread.status = thread.attentionMode === 'human' ? 'attended' : 'open';
      addEvent(thread, 'reopened', 'Conversación reabierta.', now);
      break;
    case 'saveContactNotes':
      if (typeof input.notes !== 'string') throw new InvalidPedidosDataError({ notes: ['Expected text'] });
      thread.contact.notes = input.notes.trim();
      break;
    case 'pipelineOverride':
      if (input.pipelineOverride === undefined) throw new InvalidPedidosDataError({ pipelineOverride: ['Missing stage'] });
      thread.pipelineOverride = input.pipelineOverride;
      break;
    case 'crmStageOverride':
      if (input.crmStageOverride === undefined) throw new InvalidPedidosDataError({ crmStageOverride: ['Missing stage'] });
      thread.crmStageOverride = input.crmStageOverride;
      break;
  }
}
