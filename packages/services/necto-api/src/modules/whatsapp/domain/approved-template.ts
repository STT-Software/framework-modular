import type { WhatsAppOrderNotice, WhatsAppTurnNotice } from './channel';
import type { CloudCredentials } from './cloud-api';

export type TemplateEvent = (WhatsAppTurnNotice | WhatsAppOrderNotice)['event'];
export interface ApprovedTemplate {
  id: string;
  name: string;
  language: string;
}

export abstract class WhatsAppTemplateDirectory {
  abstract approved(credentials: CloudCredentials, event: TemplateEvent): Promise<ApprovedTemplate | null>;
}

export const TEMPLATE_NAMES: Readonly<Record<TemplateEvent, string>> = {
  'turn-created': 'turno_creado',
  'turn-called': 'turno_llamado',
  'order-confirmed': 'pedido_confirmado',
  'order-ready': 'pedido_listo',
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function fixedText(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && !/[{}]/.test(value);
}

function fixedButton(value: unknown): boolean {
  if (!record(value) || !fixedText(value.text)) return false;
  const fields = Object.keys(value).filter(key => key !== 'type' && key !== 'text');
  switch (value.type) {
    case 'QUICK_REPLY': return !fields.length;
    case 'PHONE_NUMBER': return fields.length === 1 && fixedText(value.phone_number);
    case 'URL': return fields.length === 1 && fixedText(value.url) && !/%7[bd]/i.test(value.url);
    default: return false;
  }
}

// The sender supplies only body parameters. A media header or a dynamic button would need more data.
function compatible(components: unknown, event: TemplateEvent): boolean {
  if (!Array.isArray(components) || components.length > 4) return false;
  const seen = new Set<string>();
  for (const component of components) {
    if (!record(component) || typeof component.type !== 'string' || seen.has(component.type)) return false;
    seen.add(component.type);
    const { type, format, text, buttons } = component;
    if (format !== undefined && format !== 'TEXT') return false;
    if (type !== 'BUTTONS' && buttons !== undefined) return false;
    switch (type) {
      case 'BODY': {
        const pattern = event === 'turn-created'
          ? /^[^{}]*\{\{1\}\}[^{}]*\{\{2\}\}[^{}]*$/
          : /^[^{}]*\{\{1\}\}[^{}]*$/;
        if (typeof text !== 'string' || [...text].length > 1024 || !pattern.test(text)) return false;
        break;
      }
      case 'HEADER':
      case 'FOOTER':
        if (!fixedText(text)) return false;
        break;
      case 'BUTTONS':
        if (!Array.isArray(buttons) || !buttons.length || buttons.length > 10 || !buttons.every(fixedButton)) return false;
        break;
      default: return false;
    }
  }
  return seen.has('BODY');
}

export function selectApprovedTemplate(event: TemplateEvent, candidates: unknown[]): ApprovedTemplate | null {
  const name = TEMPLATE_NAMES[event];
  const seen = new Set<string>();
  const available = new Map<string, ApprovedTemplate>();
  for (const candidate of candidates) {
    if (!record(candidate) || candidate.name !== name) continue;
    const { id, language, status, category, parameter_format: format, components } = candidate;
    if (language !== 'es' && language !== 'es_CO') continue;
    // Graph sends by name and language, so even a conflicting inactive row makes the lookup ambiguous.
    if (seen.has(language)) return null;
    seen.add(language);
    if (status !== 'APPROVED' || category !== 'UTILITY' || typeof id !== 'string' || !/^\d+$/.test(id)) continue;
    // Meta defaults to positional when the format is omitted. The body must still match exactly.
    if ((format !== undefined && format !== 'POSITIONAL') || !compatible(components, event)) continue;
    available.set(language, { id, language, name });
  }
  return available.get('es') ?? available.get('es_CO') ?? null;
}
