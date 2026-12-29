import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../../platform/errors/domain-error';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import type { WhatsAppContact } from '../domain/channel';
import { WhatsAppConsent, type WhatsAppConsentDecision } from '../domain/consent';
import { WhatsAppMenuStore } from '../domain/conversation';
import { validContact, windowEndsAt } from '../domain/messaging-rules';
import { type Permissions, type Purpose, WhatsAppPermissionStore } from '../domain/permission-store';
import { type InboundText, type Line, WhatsAppConnections, WhatsAppQueue } from '../domain/queue';
import { isOptOut } from '../domain/welcome-menu';

const purposes: Purpose[] = ['turnos', 'pedidos'];

class InvalidDecision extends DomainError {
  readonly kind = 'invalid';
  constructor() { super('Invalid WhatsApp permission decision or recipient'); }
}

class UnavailableBusiness extends DomainError {
  readonly kind = 'not-found';
  constructor() { super('Business not found'); }
}

@Injectable()
export class WhatsAppPolicyService extends WhatsAppConsent {
  constructor(
    private readonly permissions: WhatsAppPermissionStore,
    private readonly businesses: BusinessDirectory,
    private readonly connections: WhatsAppConnections,
    private readonly queue: WhatsAppQueue,
    private readonly menus: WhatsAppMenuStore,
    private readonly clock: Clock,
  ) { super(); }

  async record(input: WhatsAppConsentDecision, decidedAt?: Date) {
    const now = this.clock.now();
    const at = decidedAt === undefined ? now : new Date(decidedAt);
    if (!Number.isFinite(at.getTime()) || at > now || !input || !validContact(input.recipient) || !purposes.includes(input.purpose)
      || (input.purpose === 'turnos' && input.recipient.kind !== 'phone')
      || !['granted', 'revoked'].includes(input.decision)
      || typeof input.reference !== 'string' || !input.reference.trim() || input.reference.length > 200
      || typeof input.businessId !== 'string' || !input.businessId.trim()
      || Object.keys(input).some(key => !['businessId', 'recipient', 'purpose', 'decision', 'reference'].includes(key))) {
      throw new InvalidDecision();
    }
    const change = structuredClone(input);
    const business = await this.businesses.find(change.businessId);
    if (!business || business.id !== change.businessId || (change.decision === 'granted'
      && (business.status !== 'active' || !business.modules.includes(change.purpose)))) throw new UnavailableBusiness();
    await this.permissions.record({
      ...change, source: change.purpose === 'turnos' ? 'turnos-form' : 'pedidos-form', at,
    });
  }

  async capture(line: Line, event: InboundText) {
    if (event.buttonId || !isOptOut(event.text)) return;
    const now = this.clock.now();
    await this.permissions.record({
      businessId: line.businessId, recipient: event.from, purpose: 'all', decision: 'revoked', source: 'whatsapp',
      at: event.occurredAt > now ? now : event.occurredAt,
      reference: JSON.stringify([line.wabaId, line.phoneNumberId, event.messageId]),
    });
  }

  revokedSince(line: Line, contact: WhatsAppContact, purpose: Purpose, since: Date) {
    return this.permissions.revokedSince(line.businessId, contact, purpose, since);
  }

  async status(line: Line, contact: WhatsAppContact): Promise<Permissions> {
    const state = await this.permissions.find(line.businessId, contact);
    if (state.blockedAt) return state;
    // Keep pre-registry pilot opt-outs until an explicit form decision restores permission.
    const [waiting, legacy] = await Promise.all([
      this.queue.hasPendingOptOut(line.businessId, contact),
      this.menus.lastOptOut(line, contact),
    ]);
    if (waiting) return { ...state, blockedAt: this.clock.now() };
    if (legacy && !purposes.some(key => state[key]?.status === 'granted' && state[key]!.at > legacy)) {
      return { ...state, blockedAt: legacy };
    }
    return state;
  }

  private async admin(email: string, id: string, phone: string) {
    const business = await this.businesses.find(id);
    if (!business || business.id !== id || business.status !== 'active'
      || normalizeEmail(email) !== normalizeEmail(business.boss.email)) throw new UnavailableBusiness();
    const contact = { kind: 'phone' as const, value: phone };
    if (!validContact(contact)) throw new InvalidDecision();
    return { contact, actor: business.boss.assignmentId };
  }

  async lookup(email: string, businessId: string, phone: string) {
    const { contact } = await this.admin(email, businessId, phone);
    const line = await this.connections.find(businessId);
    const state = line ? await this.status(line, contact) : await this.permissions.find(businessId, contact);
    const latest = !state.blockedAt && line && await this.queue.latest(line, phone);
    const end = latest && windowEndsAt(latest.event.occurredAt, this.clock.now());
    return {
      senderLabel: '•••• ' + phone.slice(-4), blocked: !!state.blockedAt, blockedAt: state.blockedAt?.toISOString() ?? null,
      windowEndsAt: end ? end.toISOString() : null,
      permissions: purposes.map(purpose => {
        const entry = state[purpose];
        return { purpose, status: entry?.status ?? 'unknown', at: entry?.at.toISOString() ?? null, source: entry?.source ?? null };
      }),
    };
  }

  async revoke(email: string, businessId: string, phone: string, purpose: Purpose | 'all') {
    const { contact, actor } = await this.admin(email, businessId, phone);
    if (!actor || (purpose !== 'all' && !purposes.includes(purpose))) throw new InvalidDecision();
    const current = await this.permissions.find(businessId, contact);
    if (!current.blockedAt && (purpose === 'all' || current[purpose]?.status === 'granted')) {
      await this.permissions.record({
        businessId, recipient: contact, purpose, decision: 'revoked', source: 'admin',
        at: this.clock.now(), reference: actor + '/' + randomUUID(),
      });
    }
    return this.lookup(email, businessId, phone);
  }
}
