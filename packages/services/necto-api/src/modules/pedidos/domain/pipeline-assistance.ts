import type { Conversation } from './conversation';
import { ConcurrentPedidosChangeError, InvalidPedidosDataError } from './errors';
import { ASSISTANCE_ACTIONS, type AssistanceSettings, type Opportunity, type OpportunityCommand,
  type StageSuggestion } from './opportunity-types';

const ruleVersion = 'local-1';

export function isAssistanceAction(action: OpportunityCommand['action']) {
  return ASSISTANCE_ACTIONS.some(name => action === name);
}

function conflict(): never {
  throw new ConcurrentPedidosChangeError();
}

function classify(text: string): Pick<StageSuggestion, 'stage' | 'reason' | 'confidence'> {
  const message = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ambiguous = /\b(no|nunca|tampoco|todavia|si pudiera|cancelar|cancelo)\b|[¿?]/.test(message);
  if (!ambiguous && /\b(ya (pague|transferi|consigne)|adjunto (el )?comprobante|hice la transferencia)\b/.test(message)) {
    return { stage: 'payment_validation', confidence: 'high',
      reason: 'El cliente indica que realizó un pago. Verifica el comprobante en Caja.' };
  }
  if (!ambiguous && /\b(confirmo|me lo llevo|quiero comprar|enviamelo|cerrar el pedido|lo compro)\b/.test(message)) {
    return { stage: 'closing', confidence: 'high', reason: 'El cliente expresa intención de confirmar la compra.' };
  }
  if (/\b(precio|cotizacion|cuanto cuesta|catalogo|presupuesto)\b/.test(message)) {
    return { stage: 'follow_up', confidence: 'medium', reason: 'El cliente pregunta por precios o una cotización. Revisa si necesita respuesta.' };
  }
  return { stage: 'follow_up', confidence: 'low',
    reason: 'Hay conversación reciente sin una intención clara de compra. Revisa el contexto antes de decidir.' };
}

export function reviewAssistance(thread: Conversation, item: Opportunity, command: OpportunityCommand,
  settings: AssistanceSettings | undefined, now: Date): { suggestion?: StageSuggestion; reviewedId?: string } {
  if (!settings?.enabled || settings.version !== command.assistanceVersion) conflict();
  const { action } = command;
  if (action === 'pauseAssistance' || action === 'resumeAssistance') {
    const pause = action === 'pauseAssistance';
    if (Boolean(item.assistancePaused) === pause) conflict();
    item.assistancePaused = pause;
    return {};
  }
  if (item.assistancePaused) conflict();
  const last = [...item.history].reverse().find(event => event.action === 'analyze');
  if (action === 'analyze') {
    const incoming = thread.messages.slice(item.messageOffset)
      .filter(message => message.author === 'customer' && !message.isInternalNote);
    const latest = incoming.at(-1);
    if (!latest || incoming.length < 5 || now.getTime() - latest.createdAt.getTime() < 60_000 ||
        (last?.suggestion && (incoming.length - last.suggestion.incomingCount < 3 ||
          now.getTime() - last.at.getTime() < 180_000))) {
      throw new InvalidPedidosDataError({ action: ['Insufficient new context or waiting period not reached'] });
    }
    return { suggestion: {
      ...classify(latest.text), incomingCount: incoming.length, ruleVersion,
      threadVersion: thread.version + 1, settingsVersion: settings.version,
    } };
  }
  const proposal = last?.suggestion;
  if (!last || !proposal || proposal.threadVersion !== thread.version ||
      proposal.settingsVersion !== settings.version || proposal.ruleVersion !== ruleVersion) conflict();
  if (action === 'correctSuggestion') {
    if (!command.stage || command.stage === proposal.stage) {
      throw new InvalidPedidosDataError({ stage: ['Select a different stage'] });
    }
    item.stage = command.stage;
    item.manual = true;
  } else if (action === 'acceptSuggestion') {
    if (proposal.confidence === 'low') throw new InvalidPedidosDataError({ action: ['Review the stage manually'] });
    item.stage = proposal.stage;
    item.manual = true;
  } else if (action !== 'dismissSuggestion') conflict();
  return { reviewedId: last.operationId };
}
