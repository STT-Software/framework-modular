import { analysisWindow, isAssistanceAction, reviewAssistance } from './pipeline-assistance';
import { createHash, randomUUID } from 'node:crypto';
import type { Conversation, PipelineStageId } from './conversation';
import type { Participant } from './conversation-operations';
import { ConcurrentPedidosChangeError, InvalidPedidosDataError, PedidosOperationForbiddenError } from './errors';
import type { PedidosOrder } from './order';
import type { AssistanceSettings, Opportunity, OpportunityCommand, OpportunityState, OpportunityEvent } from './opportunity-types';

const system = { id: 'system', name: 'Necto' };
const conflict = () => new ConcurrentPedidosChangeError();
function invalid(field: string): never {
  throw new InvalidPedidosDataError({ [field]: ['Invalid opportunity action'] });
}

export function activeOpportunity(thread: Conversation) {
  return thread.opportunities?.find(item => item.outcome === 'open');
}

export function fingerprint(input: OpportunityCommand) {
  const canonical = Object.entries(input).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

function snapshot(item: Opportunity): OpportunityState {
  const { stage, manual, suggestedStage, owner, nextAction, orderId, estimate, outcome } = item;
  return { stage, manual, assistancePaused: item.assistancePaused, suggestedStage, owner, nextAction, orderId, estimate, outcome };
}

const stageReasons: Record<PipelineStageId, string> = {
  initial_contact: 'Sin señales de avance en este ciclo.',
  offer_sent: 'La respuesta menciona una oferta, precio o producto.',
  follow_up: 'Se intercambiaron al menos cuatro mensajes visibles.',
  closing: 'El cliente expresó intención de compra o de pago.',
  payment_validation: 'El pedido vinculado requiere revisar el pago.',
};

function log(item: Opportunity, before: OpportunityState | null, actor: Participant, at: Date,
  action: OpportunityEvent['action'], command?: OpportunityCommand, review?: ReturnType<typeof reviewAssistance>) {
  if (before?.stage !== item.stage) item.stageChangedAt = at;
  const automatic = action === 'signal' || action === 'automatic' || (action === 'open' && !item.manual);
  const signal = item.suggestedStage ?? item.stage;
  const reason = item.orderId && signal === 'closing' ? 'Pedido nuevo vinculado.' : stageReasons[signal];
  item.history.push({
    ...review, action, actor, at, before, after: snapshot(item), operationId: command?.operationId ?? randomUUID(),
    fingerprint: command && fingerprint(command), reason: automatic ? reason : command?.reason?.trim(),
  });
}

// Only the current sales cycle contributes signals. Chat closure and private notes never decide a sale.
export function suggestedStage(thread: Conversation, offset: number, order?: PedidosOrder): PipelineStageId {
  if (order && order.stage !== 'cancelled') return order.paid || order.paymentMethod === 'transfer' || order.stage !== 'new' ? 'payment_validation' : 'closing';
  const messages = thread.messages.slice(offset).filter(message => !message.isInternalNote);
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const recent = messages.filter(m => m.author === 'customer').slice(-3).map(m => normalize(m.text)).join(' ');
  if (/confirmo|me lo llevo|direccion es|enviamelo|listo pido|quiero cerrar|aparta|cerrar el pedido|comprobante|ya pague|ya transferi/.test(recent)) {
    return 'closing';
  }
  if (messages.length >= 4) return 'follow_up';
  if (messages.some(m => m.author !== 'customer' && /\$|precio|catalogo|menu|disponible|te recomiendo|combo|oferta|envio gratis/.test(normalize(m.text)))) {
    return 'offer_sent';
  }
  return 'initial_contact';
}

function assigned(thread: Conversation) {
  return thread.assignedOperatorId && thread.assignedOperatorName
    ? { id: thread.assignedOperatorId, name: thread.assignedOperatorName } : null;
}

export function startOpportunity(thread: Conversation, now: Date, actor = system, command?: OpportunityCommand) {
  if (activeOpportunity(thread)) throw conflict();
  const previous = thread.opportunities ?? [];
  const offset = previous.length ? thread.messages.length : 0;
  const signal = suggestedStage(thread, offset);
  const legacy = !previous.length && thread.pipelineOverride?.autoSnapshot === signal ? thread.pipelineOverride.stage : undefined;
  const item: Opportunity = {
    id: randomUUID(), createdAt: now, stageChangedAt: now, outcome: 'open', messageOffset: offset,
    stage: command?.stage ?? legacy ?? signal, manual: !!(command?.stage || legacy),
    suggestedStage: signal, owner: assigned(thread), nextAction: null, history: [],
  };
  log(item, null, actor, now, 'open', command);
  thread.opportunities = [...previous, item];
  thread.pipelineOverride = null;
  return item;
}

export function syncOpportunity(thread: Conversation, now: Date, actor: Participant, order?: PedidosOrder, deferMovement = false) {
  const item = activeOpportunity(thread);
  if (!item) return;
  const owner = assigned(thread);
  if (!item.owner && owner) {
    const before = snapshot(item);
    item.owner = owner;
    log(item, before, actor, now, 'assignment');
  }
  if (item.orderId && (item.orderId !== order?.id || order.stage === 'cancelled')) return;
  const stage = suggestedStage(thread, item.messageOffset, item.orderId ? order : undefined);
  if (stage === item.suggestedStage) return;
  const before = snapshot(item);
  item.suggestedStage = stage;
  if (!item.manual && !deferMovement) item.stage = stage;
  log(item, before, system, now, 'signal');
}

export function applyOpportunity(thread: Conversation, command: OpportunityCommand, actor: Participant,
  operators: Participant[], admin: boolean, now: Date, order?: PedidosOrder, settings?: AssistanceSettings) {
  const { action, stage, reason, task, dueAt, ownerId, orderId } = command;
  if (thread.version !== command.expectedVersion) throw conflict();
  if (command.estimate !== undefined && action !== 'estimate') invalid('estimate');
  if (!isAssistanceAction(action) && command.assistanceVersion !== undefined) invalid('assistanceVersion');
  if (stage !== undefined && action !== 'move' && action !== 'open' && action !== 'correctSuggestion') invalid('stage');
  if (reason !== undefined && action !== 'lost' && action !== 'correct') invalid('reason');
  if (orderId !== undefined && action !== 'link') invalid('orderId');
  if (action !== 'plan' && (ownerId !== undefined || task !== undefined || dueAt !== undefined)) invalid('task');
  if (action === 'open') {
    if (command.opportunityId) invalid('opportunityId');
    startOpportunity(thread, now, actor, command);
    return;
  }
  if (!command.opportunityId) invalid('opportunityId');
  const item = thread.opportunities?.find(candidate => candidate.id === command.opportunityId);
  if (!item || (item.outcome !== 'open' && action !== 'correct')) throw conflict();
  const before = snapshot(item);
  if (isAssistanceAction(action)) {
    const review = reviewAssistance(thread, item, command, settings, now);
    log(item, before, actor, now, action, command, review);
    return;
  }
  switch (action) {
    case 'estimate':
      if (command.estimate === null) delete item.estimate;
      else if (command.estimate === undefined || !Number.isSafeInteger(command.estimate) || command.estimate < 0) invalid('estimate');
      else item.estimate = command.estimate;
      break;
    case 'move':
      item.stage = stage ?? invalid('stage');
      item.manual = true;
      break;
    case 'automatic':
      item.suggestedStage = suggestedStage(thread, item.messageOffset, order);
      item.stage = item.suggestedStage;
      item.manual = false;
      break;
    case 'plan': {
      const owner = ownerId === 'admin' ? { id: 'admin', name: 'Administrador' } : operators.find(op => op.id === ownerId);
      if (!owner) invalid('ownerId');
      item.owner = { id: owner.id, name: owner.name };
      if (task !== undefined || dueAt !== undefined) {
        if (!task?.trim() || !dueAt || !Number.isFinite(Date.parse(dueAt))) invalid('task');
        item.nextAction = { text: task.trim(), dueAt: new Date(dueAt) };
      }
      break;
    }
    case 'complete':
      if (!item.nextAction) invalid('task');
      item.nextAction = null;
      break;
    case 'link':
      if (!order || order.id !== orderId || order.stage === 'cancelled') invalid('orderId');
      if (thread.opportunities?.some(other => other.id !== item.id && other.orderId === orderId)) throw conflict();
      item.orderId = order.id;
      item.suggestedStage = suggestedStage(thread, item.messageOffset, order);
      if (!item.manual) item.stage = item.suggestedStage;
      break;
    case 'lost':
    case 'won':
      if (action === 'lost' && !reason?.trim()) invalid('reason');
      if (action === 'won' && (!order?.paid || order.stage === 'cancelled' || item.orderId !== order.id)) invalid('orderId');
      item.outcome = action;
      item.resolvedAt = now;
      item.nextAction = null;
      break;
    case 'correct':
      if (!admin) throw new PedidosOperationForbiddenError('Only administrators can correct a result');
      if (!reason?.trim()) invalid('reason');
      if (item.outcome === 'open' || activeOpportunity(thread)) throw conflict();
      item.outcome = 'open';
      delete item.resolvedAt;
      break;
  }
  log(item, before, actor, now, action, command);
}

// Only a fresh inbound message schedules work. A later decision invalidates the captured version.
export function scheduleAnalysis(thread: Conversation, settings: AssistanceSettings) {
  delete thread.automation;
  const sale = activeOpportunity(thread);
  if (!settings.enabled || !settings.rules?.length || !sale || sale.assistancePaused || thread.status === 'closed') return;
  const window = analysisWindow(thread, sale);
  if (window) thread.automation = {
    dueAt: window.dueAt, opportunityId: sale.id, settingsVersion: settings.version, threadVersion: thread.version + 1,
  };
}

export function runAnalysis(thread: Conversation, settings: AssistanceSettings, now: Date) {
  const pending = thread.automation;
  const sale = activeOpportunity(thread);
  if (!settings.enabled || !settings.rules?.length || !pending || pending.dueAt > now ||
      pending.threadVersion !== thread.version || pending.settingsVersion !== settings.version ||
      !sale || sale.id !== pending.opportunityId || sale.assistancePaused || thread.status === 'closed') return false;
  const before = snapshot(sale);
  const command: OpportunityCommand = {
    action: 'analyze', operationId: randomUUID(), expectedVersion: thread.version,
    opportunityId: sale.id, assistanceVersion: settings.version,
  };
  const review = reviewAssistance(thread, sale, command, settings, now);
  const suggestion = review.suggestion!;
  const rule = settings.rules.find(candidate => candidate.stage === suggestion.stage);
  const threshold = rule?.threshold ?? 'suggest';
  const meetsThreshold = suggestion.confidence === 'high' ||
    (threshold === 'medium' && suggestion.confidence === 'medium');
  suggestion.threshold = threshold;
  suggestion.automated = 'suggested';
  if ((threshold === 'high' || threshold === 'medium') && meetsThreshold && !sale.manual && !sale.orderId) {
    suggestion.automated = sale.stage === suggestion.stage ? 'unchanged' : 'moved';
    sale.stage = suggestion.stage;
  }
  log(sale, before, system, now, 'analyze', command, review);
  delete thread.automation;
  thread.updatedAt = now;
  return true;
}
