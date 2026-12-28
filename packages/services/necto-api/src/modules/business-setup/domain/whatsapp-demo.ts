import { DomainError } from '../../../platform/errors/domain-error';
import type { BusinessModuleId } from '../../businesses/public';

export const WHATSAPP_ACTIONS = ['connect', 'reconnect', 'check', 'test', 'disconnect', 'save-event'] as const;
export const WHATSAPP_EVENTS = [
  { id: 'turn-created', module: 'turnos', templateName: 'turno_creado', text: 'Tu turno {{codigo}} en {{negocio}} está registrado.' },
  { id: 'turn-called', module: 'turnos', templateName: 'turno_llamado', text: 'Es tu turno {{codigo}}. Te esperamos en {{negocio}}.' },
  { id: 'order-confirmed', module: 'pedidos', templateName: 'pedido_confirmado', text: '{{negocio}} confirmó tu pedido {{codigo}}.' },
  { id: 'order-ready', module: 'pedidos', templateName: 'pedido_listo', text: 'Tu pedido {{codigo}} está listo para recoger en {{negocio}}.' },
] as const;

type Action = (typeof WHATSAPP_ACTIONS)[number];
export type WhatsAppEventId = (typeof WHATSAPP_EVENTS)[number]['id'];

export interface WhatsAppDemoInput {
  version: number;
  action: Action;
  eventId?: WhatsAppEventId;
  enabled?: boolean;
  text?: string;
}

export interface WhatsAppPreference {
  id: WhatsAppEventId;
  enabled: boolean;
  text: string;
}

export interface WhatsAppActivity {
  action: Action;
  at: Date;
  eventId?: WhatsAppEventId;
}

/** Only local preferences and simulated activity. There is no recipient, credential or external account. */
export interface WhatsAppDemo {
  version: number;
  connected: boolean;
  lastCheckedAt: Date | null;
  preferences: WhatsAppPreference[];
  history: WhatsAppActivity[];
}

export function emptyWhatsAppDemo(): WhatsAppDemo {
  return { version: 0, connected: false, lastCheckedAt: null, preferences: [], history: [] };
}

export class WhatsAppDemoConflict extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'whatsapp-demo-conflict';
  constructor() {
    super('Refresh the current demo settings before trying this action');
  }
}

export class WhatsAppDemoDisabled extends DomainError {
  readonly kind = 'forbidden';
  override readonly code = 'whatsapp-demo-disabled';
  constructor() {
    super('The WhatsApp demo is disabled');
  }
}

class InvalidWhatsAppAction extends DomainError {
  readonly kind = 'invalid';
  override readonly fields: Record<string, string[]>;
  constructor(field: string, reason: string) {
    super(reason);
    this.fields = { [field]: [reason] };
  }
}

export function availableEvents(modules: readonly BusinessModuleId[]) {
  return WHATSAPP_EVENTS.filter(event => modules.includes(event.module));
}

/** A manual test records the chosen event locally even when its automatic notice is off. */
export function applyWhatsAppAction(
  current: WhatsAppDemo,
  input: WhatsAppDemoInput,
  modules: readonly BusinessModuleId[],
  now: Date,
): WhatsAppDemo {
  const { version, action, eventId, enabled } = input;
  if (version !== current.version) throw new WhatsAppDemoConflict();
  if (action === 'test' || action === 'save-event') {
    if (!availableEvents(modules).some(event => event.id === eventId)) {
      throw new InvalidWhatsAppAction('eventId', 'Choose an event of an enabled module');
    }
  } else if (eventId !== undefined) {
    throw new InvalidWhatsAppAction('eventId', 'This action does not accept an event');
  }
  if (action !== 'save-event' && (enabled !== undefined || input.text !== undefined)) {
    throw new InvalidWhatsAppAction('action', 'Only save-event accepts template settings');
  }

  const next = { ...current, version: version + 1 };
  switch (action) {
    case 'connect':
    case 'reconnect':
      if (action === 'connect' ? current.connected : !current.lastCheckedAt) throw new WhatsAppDemoConflict();
      next.connected = true;
      next.lastCheckedAt = now;
      break;
    case 'check':
    case 'test':
    case 'disconnect':
      if (!current.connected) throw new WhatsAppDemoConflict();
      if (action === 'check') next.lastCheckedAt = now;
      if (action === 'disconnect') next.connected = false;
      break;
    case 'save-event': {
      if (enabled === undefined) throw new InvalidWhatsAppAction('enabled', 'Choose whether to enable this notice');
      const text = input.text?.trim();
      if (!text || text.length > 500 || /[{}]/.test(text.replace(/{{(negocio|codigo)}}/g, ''))) {
        throw new InvalidWhatsAppAction('text', 'Use 1 to 500 characters and only {{negocio}} or {{codigo}} as placeholders');
      }
      const preference = { id: eventId!, enabled, text };
      next.preferences = [...current.preferences.filter(item => item.id !== eventId), preference];
      break;
    }
  }
  const entry = { action, at: now, ...(eventId && { eventId }) };
  next.history = [entry, ...current.history].slice(0, 20);
  return next;
}
