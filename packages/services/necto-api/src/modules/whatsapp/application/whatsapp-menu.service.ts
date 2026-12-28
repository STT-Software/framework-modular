import { Injectable } from '@nestjs/common';
import { DomainError } from '../../../platform/errors/domain-error';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { type BusinessAccessView, BusinessDirectory } from '../../businesses/public';
import { WhatsAppMenuStore } from '../domain/conversation';
import type { AssignedRoute } from '../domain/events';
import { routeMenu } from '../domain/menu-routing';
import { type Line, type OutgoingJob, type PendingText, sameLine, WhatsAppConnections } from '../domain/queue';
import { decideMenu, type MenuInput, type MenuModule, type MenuResult, welcomeMenu } from '../domain/welcome-menu';
import { WhatsAppTestService } from './whatsapp-test.service';
import { WhatsAppPolicyService } from './whatsapp-policy.service';

const destinations: MenuModule[] = ['turnos', 'pedidos'];
const options = (business: BusinessAccessView) => destinations.filter(id => business.modules.includes(id));

class MenuUnavailable extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'whatsapp-menu-unavailable';
  constructor() { super('The WhatsApp pilot is not available for this business'); }
}

class BusinessNotFound extends DomainError {
  readonly kind = 'not-found';
  constructor() { super('Business not found'); }
}

class InvalidPreview extends DomainError {
  readonly kind = 'invalid';
  constructor() { super('Invalid menu preview messages'); }
}

function previewInput(value: unknown, previous: MenuResult): MenuInput {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 1) throw new InvalidPreview();
  if ('text' in value && typeof value.text === 'string' && value.text.trim() && value.text.length <= 300) {
    return { text: value.text };
  }
  if ('choice' in value) {
    const chosen = previous.buttons.find(button => button.id === value.choice);
    if (chosen) return { choice: chosen.id };
  }
  throw new InvalidPreview();
}

@Injectable()
export class WhatsAppMenuService {
  constructor(
    private readonly store: WhatsAppMenuStore,
    private readonly connections: WhatsAppConnections,
    private readonly tests: WhatsAppTestService,
    private readonly businesses: BusinessDirectory,
    private readonly clock: Clock,
    private readonly policy: WhatsAppPolicyService,
  ) {}

  private async business(email: string, id: string) {
    const business = await this.businesses.find(id);
    if (!business || business.id !== id || business.status !== 'active'
      || normalizeEmail(business.boss.email) !== normalizeEmail(email)) throw new BusinessNotFound();
    return business;
  }

  private async context(email: string, id: string) {
    const business = await this.business(email, id);
    const modules = options(business);
    const line = await this.connections.find(id);
    const pilot = line && await this.tests.pilotLine(id);
    const available = !!pilot && sameLine(line, pilot.line) && modules.length > 0;
    const enabled = !!line && !!await this.store.activation(line);
    return { line, settings: { enabled, available, modules, ...welcomeMenu(business.name, modules) } };
  }

  async settings(email: string, id: string) {
    return (await this.context(email, id)).settings;
  }

  async configure(email: string, id: string, enabled: boolean) {
    const { line, settings } = await this.context(email, id);
    if (!line || (enabled && !settings.available)) throw new MenuUnavailable();
    if (enabled === settings.enabled) return settings;
    if (!await this.store.configure(line, enabled, this.clock.now())) throw new MenuUnavailable();
    return { ...settings, enabled };
  }

  async preview(email: string, id: string, messages: unknown[]) {
    const business = await this.business(email, id);
    const modules = options(business);
    if (!Array.isArray(messages) || !messages.length || messages.length > 20) throw new InvalidPreview();
    let result: MenuResult = { state: 'idle', reply: null, buttons: [] };
    for (const message of messages) {
      result = decideMenu(business.name, modules, result.state, previewInput(message, result));
    }
    return result;
  }

  async handle(entry: PendingText, business: BusinessAccessView, quoted: AssignedRoute | null, now: Date) {
    const modules = options(business);
    // Retry the idempotent write after a crash between persisting a webhook and acknowledging it.
    await this.policy.capture(entry, entry.event);
    const permissions = await this.policy.status(entry, entry.event.from);
    if (permissions.blockedAt) {
      return this.store.transition(entry, null, now, () => ({ state: 'opted-out', modules: '' }));
    }
    if (!await this.tests.permitsMenu(entry, entry.event.from)) return undefined;
    const activation = modules.length ? await this.store.activation(entry) : null;
    if (!activation) return undefined;
    return this.store.transition(entry, activation, now, (previous, prompt) =>
      routeMenu(business.name, modules, entry, previous?.state === 'opted-out' ? null : previous, prompt, quoted));
  }

  async stillAllowed(job: OutgoingJob, line: Line, business: BusinessAccessView) {
    if (!sameLine(line, job) || options(business).join(',') !== job.menuModules
      || !await this.tests.permitsMenu(job, job.message.recipient)) return false;
    const activation = await this.store.activation(job);
    return !!activation && activation.version === job.menuVersion
      && !(await this.policy.status(job, job.message.recipient)).blockedAt && this.store.canDispatch(job, this.clock.now());
  }

  resolveAdvisor(line: Line, id: string, route: AssignedRoute | null, actorId: string, now: Date) {
    return this.store.resolveAdvisor(line, id, route, actorId, now);
  }
}
