import { isAssistanceAction, validateRules } from '../domain/pipeline-assistance';
import { validateLayout, type PipelineStage } from '../domain/pipeline';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import type {
  ChannelConfigState, Conversation, ConversationAction, InboundMessage, OrderNotificationEventType,
} from '../domain/conversation';
import { scheduleAnalysis, activeOpportunity, applyOpportunity, fingerprint, startOpportunity, syncOpportunity } from '../domain/opportunity';
import type { AutomationRule, OpportunityCommand } from '../domain/opportunity-types';
import { DEFAULT_CHANNEL_CONFIG, LOCAL_CHANNEL } from '../domain/conversation-config';
import {
  addEvent, appendMessage, applyAction, assignHuman, conversationPhone, messageText, newConversation,
} from '../domain/conversation-operations';
import { formatOrderNotificationMessage, generateLocalBotReply } from '../domain/conversation-replies';
import {
  ConcurrentPedidosChangeError, ConversationNotFoundError, InvalidPedidosDataError,
  PedidosIdempotencyConflictError, PedidosOrderNotFoundError,
} from '../domain/errors';
import { PedidosConversationRepository } from '../domain/pedidos-conversation.repository';
import { PedidosOrderRepository } from '../domain/pedidos-order.repository';
import { PedidosCatalogRepository } from '../domain/storefront';
import { PedidosOperationService, type PedidosOperationCaller } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';

type Scope = Awaited<ReturnType<PedidosOperationService['requireConversationAccess']>>;

@Injectable()
export class PedidosConversationsService {
  constructor(
    private readonly operation: PedidosOperationService,
    private readonly repository: PedidosConversationRepository,
    private readonly orders: PedidosOrderRepository,
    private readonly catalog: PedidosCatalogRepository,
    private readonly writes: PedidosWrites,
    private readonly clock: Clock,
  ) {}

  async list(caller: PedidosOperationCaller) {
    const { business, operators } = await this.operation.requireConversationAccess(caller);
    const [conversations, channelConfig, layout, assistance] = await Promise.all([
      this.repository.list(caller.businessId), this.repository.getConfig(caller.businessId),
      this.repository.getLayout(caller.businessId), this.repository.getAssistance(caller.businessId),
    ]);
    return {
      conversations, channelConfig: { ...channelConfig, ...LOCAL_CHANNEL }, layout, assistance, timezone: business.timezone,
      owners: [{ id: 'admin', name: 'Administrador' }, ...operators.map(({ id, name }) => ({ id, name }))],
    };
  }

  setAssistance(caller: PedidosOperationCaller, input: { expectedVersion: number; enabled: boolean; rules?: AutomationRule[] }) {
    return this.writes.run(caller.businessId, async () => {
      await this.operation.requireConversationAccess(caller, true);
      const rules = input.enabled && input.rules ? validateRules(input.rules) : undefined;
      return this.repository.saveAssistance(caller.businessId, {
        version: input.expectedVersion, enabled: input.enabled, ...(rules && { rules }),
      });
    });
  }

  publishLayout(caller: PedidosOperationCaller, input: { expectedVersion: number; stages: PipelineStage[] }) {
    return this.writes.run(caller.businessId, async () => {
      await this.operation.requireConversationAccess(caller, true);
      return this.repository.saveLayout(caller.businessId, {
        version: input.expectedVersion, stages: validateLayout(input.stages),
      });
    });
  }

  configure(caller: PedidosOperationCaller, input: Partial<ChannelConfigState>) {
    return this.writes.run(caller.businessId, async () => {
      await this.operation.requireConversationAccess(caller, true);
      const entries = Object.entries(input).filter(([, value]) => value !== undefined);
      if (!entries.length || entries.some(([key]) => !Object.hasOwn(DEFAULT_CHANNEL_CONFIG, key))) {
        throw new InvalidPedidosDataError({ config: ['Expected supported settings'] });
      }
      const saved = await this.repository.updateConfig(caller.businessId, {
        ...Object.fromEntries(entries), ...LOCAL_CHANNEL,
      });
      return { ...saved, ...LOCAL_CHANNEL };
    });
  }

  private write(caller: PedidosOperationCaller, change: (scope: Scope, now: Date) => Promise<Conversation | { replay: Conversation }>, mode: 'standard' | 'inbound' | 'assistance' | 'receipt' = 'standard') {
    return this.writes.run(caller.businessId, async () => {
      const scope = await this.operation.requireConversationAccess(caller);
      const now = this.clock.now();
      const thread = await change(scope, now);
      if ('replay' in thread) return thread.replay;
      if (mode !== 'assistance') {
        const settings = await this.repository.getAssistance(caller.businessId);
        syncOpportunity(thread, now, scope.actor, undefined, !!(settings.enabled && settings.rules?.length));
        if (mode === 'inbound') scheduleAnalysis(thread, settings);
        else if (mode === 'receipt' && thread.automation && thread.automation.settingsVersion === settings.version) {
          thread.automation.threadVersion = thread.version + 1;
        } else delete thread.automation;
      } else delete thread.automation;
      thread.updatedAt = now;
      return this.repository.save(thread);
    });
  }

  private async find(businessId: string, id: string) {
    const thread = await this.repository.find(businessId, id);
    if (!thread) throw new ConversationNotFoundError();
    return thread;
  }

  opportunity(caller: PedidosOperationCaller, id: string, command: OpportunityCommand) {
    const assistance = isAssistanceAction(command.action);
    return this.write(caller, async ({ actor, operators }, now) => {
      const thread = await this.find(caller.businessId, id);
      const previous = thread.opportunities?.flatMap(item => item.history).find(event => event.operationId === command.operationId);
      if (previous) {
        if (previous.fingerprint !== fingerprint(command) || previous.actor.id !== actor.id) throw new PedidosIdempotencyConflictError();
        return { replay: thread };
      }
      if (command.expectedVersion !== thread.version) throw new ConcurrentPedidosChangeError();
      const orderId = command.action === 'link' ? command.orderId
        : command.action === 'won' || command.action === 'automatic' ? activeOpportunity(thread)?.orderId : undefined;
      const order = orderId ? await this.orders.findById(caller.businessId, orderId) : undefined;
      if (orderId && (!order || conversationPhone(order.customerPhone) !== thread.normalizedPhone)) {
        throw new PedidosOrderNotFoundError();
      }
      const settings = assistance ? await this.repository.getAssistance(caller.businessId) : undefined;
      applyOpportunity(thread, command, actor, operators, caller.role === 'admin', now, order ?? undefined, settings);
      return thread;
    }, assistance ? 'assistance' : 'standard');
  }

  state(caller: PedidosOperationCaller, id: string, input: ConversationAction) {
    return this.write(caller, async ({ actor, operators }, now) => {
      const thread = await this.find(caller.businessId, id);
      applyAction(thread, input, actor, operators, now);
      // Honor legacy drag commands without creating a second source of truth.
      if (input.action === 'pipelineOverride' && activeOpportunity(thread)) {
        const item = activeOpportunity(thread)!;
        applyOpportunity(thread, {
          action: input.pipelineOverride ? 'move' : 'automatic', stage: input.pipelineOverride?.stage,
          opportunityId: item.id, expectedVersion: thread.version, operationId: randomUUID(),
        }, actor, operators, caller.role === 'admin', now);
      }
      return thread;
    }, input.action === 'markRead' || input.action === 'markUnread' ? 'receipt' : 'standard');
  }

  message(caller: PedidosOperationCaller, id: string, input: { text: string; isInternalNote?: boolean }) {
    return this.write(caller, async ({ actor, operators }, now) => {
      const thread = await this.find(caller.businessId, id);
      const text = messageText(input.text);
      if (!input.isInternalNote) {
        if (thread.attentionMode === 'bot') applyAction(thread, { action: 'takeOver' }, actor, operators, now);
        else if (thread.status === 'closed') applyAction(thread, { action: 'reopen' }, actor, operators, now);
        thread.status = 'attended';
        thread.needsAttention = false;
        thread.unreadCount = 0;
      }
      appendMessage(thread, now, { author: 'agent', authorName: actor.name, text, isInternalNote: !!input.isInternalNote });
      return thread;
    });
  }

  inbound(caller: PedidosOperationCaller, input: InboundMessage) {
    const { businessId } = caller;
    return this.write(caller, async ({ business, paymentMethods }, now) => {
      const text = messageText(input.text);
      const phone = conversationPhone(input.phone);
      const thread = await this.repository.findContact(businessId, phone, input.channel)
        ?? newConversation(businessId, input, now);
      const duplicate = input.operationId && thread.messages.find(m => m.wamid === input.operationId);
      if (duplicate) {
        if (duplicate.text !== text) throw new PedidosIdempotencyConflictError();
        return { replay: thread };
      }
      if (thread.version === 0) startOpportunity(thread, now);
      if (thread.status === 'closed') {
        thread.status = thread.attentionMode === 'human' ? 'attended' : 'open';
        addEvent(thread, 'reopened', 'Conversación reabierta por mensaje del cliente.', now);
      }
      appendMessage(thread, now, { author: 'customer', authorName: thread.contact.name, text, wamid: input.operationId });
      const config = await this.repository.getConfig(businessId);
      if (thread.attentionMode === 'bot' && thread.aiActive && config.masterAutoReply) {
        const [orders, catalog] = await Promise.all([
          this.orders.findByBusinessId(businessId), this.catalog.get(businessId),
        ]);
        const linked = orders.filter(order => order.customerPhone && conversationPhone(order.customerPhone) === phone);
        const reply = generateLocalBotReply(text, thread, linked, catalog?.products ?? [], config, paymentMethods);
        if (!reply.requestHuman && config.businessHoursEnabled && config.outOfHoursMessage &&
            !withinHours(now, business.timezone, config)) {
          reply.text = config.outOfHoursMessage;
          reply.traceability = {
            flow: 'Fuera de horario', moduleTag: 'Atención', suggestedAction: 'Responder al abrir', confidence: 1,
          };
        }
        appendMessage(thread, now, {
          author: 'bot', authorName: config.assistantName || DEFAULT_CHANNEL_CONFIG.assistantName, text: reply.text,
          traceability: reply.traceability, orderId: reply.traceability.orderId,
        });
        if (reply.requestHuman) {
          thread.status = 'waiting';
          thread.needsAttention = true;
          thread.aiActive = false;
          addEvent(thread, 'handoff_requested', 'El asistente solicitó atención humana.', now);
        }
      }
      return thread;
    }, 'inbound');
  }

  private async orderThread(businessId: string, orderId: string, now: Date, conversationId?: string) {
    const order = await this.orders.findById(businessId, orderId);
    if (!order) throw new PedidosOrderNotFoundError();
    const phone = conversationPhone(order.customerPhone);
    const address = [order.address?.street, order.address?.city].filter(Boolean).join(', ');
    if (conversationId && order.conversationId && conversationId !== order.conversationId) {
      throw new ConversationNotFoundError();
    }
    const sourceId = order.conversationId ?? conversationId;
    const thread = sourceId
      ? await this.find(businessId, sourceId)
      : await this.repository.findLinkedOrder(businessId, orderId)
        ?? await this.repository.findContact(businessId, phone)
        ?? newConversation(businessId, {
          channel: 'whatsapp', phone: order.customerPhone, name: order.customerName, address,
        }, now);
    if (thread.normalizedPhone !== phone) throw new ConversationNotFoundError();
    if (address && !thread.contact.address) thread.contact.address = address;
    return { order, thread };
  }

  receipt(caller: PedidosOperationCaller, input: { orderId: string; text?: string; conversationId?: string }) {
    return this.write(caller, async ({ actor }, now) => {
      const { order, thread } = await this.orderThread(caller.businessId, input.orderId, now, input.conversationId);
      const text = messageText(input.text?.trim() || `Hola, aquí tienes el resumen de tu pedido ${order.code}.`);
      const orderEventKey = `receipt:${order.id}:${order.version}`;
      if (thread.messages.some(m => m.orderEventKey === orderEventKey && m.text === text)) return { replay: thread };
      if (!thread.assignedOperatorId) assignHuman(thread, actor);
      if (thread.status === 'closed') thread.status = 'attended';
      thread.needsAttention = false;
      appendMessage(thread, now, { author: 'agent', authorName: actor.name, orderId: order.id, orderEventKey, text });
      addEvent(thread, 'order_linked', `Resumen del pedido ${order.code} registrado en el chat local.`, now);
      return thread;
    });
  }

  orderEvent(caller: PedidosOperationCaller, input: { orderId: string; eventType: OrderNotificationEventType }) {
    return this.write(caller, async ({ business, profile, actor }, now) => {
      const { order, thread } = await this.orderThread(caller.businessId, input.orderId, now);
      const { eventType } = input;
      const orderEventKey = `${eventType}:${order.id}:${order.version}`;
      if (thread.messages.some(m => m.orderEventKey === orderEventKey)) return { replay: thread };
      syncOpportunity(thread, now, actor, order);
      const incident = eventType === 'delivery_incident';
      const valid = incident ? order.deliveryAttempts.length > 0
        : eventType === 'paid' ? order.paid : eventType === 'advanced' || eventType === order.stage;
      if (!valid) throw new InvalidPedidosDataError({ eventType: ['Event does not match the order'] });
      const config = await this.repository.getConfig(caller.businessId);
      appendMessage(thread, now, {
        author: 'bot', authorName: config.assistantName || DEFAULT_CHANNEL_CONFIG.assistantName, orderId: order.id, orderEventKey,
        text: formatOrderNotificationMessage(eventType, order, business.name, profile),
        traceability: {
          flow: 'Notificación automática de pedido', moduleTag: incident ? 'Incidencias' : 'Pedidos',
          suggestedAction: incident ? 'Contactar al cliente' : 'Monitorear avance del pedido',
          confidence: 0.99, orderId: order.id,
        },
      });
      if (incident) {
        thread.needsAttention = true;
        if (thread.status === 'open') {
          thread.status = 'waiting';
          thread.aiActive = false;
        }
        addEvent(thread, 'handoff_requested', `Novedad de entrega en pedido ${order.code}.`, now);
      }
      return thread;
    });
  }
}

function withinHours(now: Date, timeZone: string, config: ChannelConfigState) {
  const parts = new Intl.DateTimeFormat('es-CO', {
    timeZone, weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
  const time = part('hour') + ':' + part('minute');
  const { openTime, closeTime, workDays } = config;
  const overnight = openTime > closeTime;
  const day = overnight && time < closeTime
    ? new Intl.DateTimeFormat('es-CO', { timeZone, weekday: 'long' }).format(now.getTime() - 86_400_000)
    : part('weekday');
  return workDays.some(value => value.toLowerCase() === day.toLowerCase()) &&
    (overnight ? time >= openTime || time < closeTime : time >= openTime && time < closeTime);
}
