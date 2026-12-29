import { createHash } from 'node:crypto';
import { DomainError } from '../../../platform/errors/domain-error';
import type { WhatsAppContact } from './channel';
import { validContact } from './messaging-rules';

export type Purpose = 'turnos' | 'pedidos';
export type PermissionSource = 'turnos-form' | 'pedidos-form' | 'admin' | 'whatsapp';

export interface PermissionChange {
  businessId: string;
  recipient: WhatsAppContact;
  purpose: Purpose | 'all';
  decision: 'granted' | 'revoked';
  source: PermissionSource;
  at: Date;
  reference: string;
}

export interface PermissionEntry {
  status: 'granted' | 'revoked';
  at: Date;
  source: PermissionSource;
  version: string;
}

export interface Permissions {
  blockedAt: Date | null;
  turnos?: PermissionEntry;
  pedidos?: PermissionEntry;
}

export abstract class WhatsAppPermissionStore {
  abstract find(businessId: string, recipient: WhatsAppContact): Promise<Permissions>;
  abstract revokedSince(businessId: string, recipient: WhatsAppContact, purpose: Purpose, since: Date): Promise<boolean>;
  abstract record(change: PermissionChange): Promise<Permissions>;
}

class InvalidPermission extends DomainError {
  readonly kind = 'invalid';
  constructor() { super('Invalid WhatsApp permission change'); }
}

export class PermissionConflict extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'whatsapp-permission-conflict';
  constructor() { super('WhatsApp permission reference already used'); }
}

export type PermissionEvent = Pick<PermissionChange, 'businessId' | 'purpose' | 'decision' | 'source' | 'at'> & {
  scope: string;
  version: string;
};

// A later individual revocation must not erase the original global opt-out.
export type PermissionState = Omit<Permissions, 'blockedAt'> & { lastGlobalAt: Date | null };

const digest = (parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const identifier = (value: unknown) => typeof value === 'string' && !!value && value.trim() === value;

export function permissionScope(businessId: string, recipient: WhatsAppContact): string {
  if (!identifier(businessId) || !validContact(recipient)) throw new InvalidPermission();
  return digest([businessId, recipient.kind, recipient.value]);
}

/** Snapshot the evidence before the first write, excluding the raw contact and source reference. */
export function permissionEvent(change: PermissionChange): PermissionEvent {
  if (!change) throw new InvalidPermission();
  const { purpose, decision, source, at, reference } = change;
  if (!identifier(reference) || !(at instanceof Date) || !Number.isFinite(at.getTime())
    || !['turnos', 'pedidos', 'all'].includes(purpose) || !['granted', 'revoked'].includes(decision)
    || !['turnos-form', 'pedidos-form', 'whatsapp', 'admin'].includes(source)) throw new InvalidPermission();
  if (source === 'turnos-form' || source === 'pedidos-form') {
    if (source !== purpose + '-form') throw new InvalidPermission();
  } else if (decision !== 'revoked') {
    throw new InvalidPermission();
  }
  const scope = permissionScope(change.businessId, change.recipient);
  return { businessId: change.businessId, scope, purpose, decision, source, at: new Date(at), version: digest([scope, source, reference]) };
}

/** Retries may carry a new receipt time. They must never replace the original decision time. */
export function assertPermissionReplay(prior: Omit<PermissionEvent, 'version'>, event: PermissionEvent): void {
  if (prior.businessId !== event.businessId || prior.scope !== event.scope || prior.source !== event.source
    || prior.purpose !== event.purpose || prior.decision !== event.decision) throw new PermissionConflict();
}

function supersedes(prior: PermissionEntry | undefined, next: PermissionEntry): boolean {
  if (!prior || next.at > prior.at) return true;
  if (next.at < prior.at) return false;
  if (next.status !== prior.status) return next.status === 'revoked';
  // Equal decisions at the same instant must converge regardless of delivery order.
  return next.version > prior.version;
}

export function applyPermission(current: PermissionState | null, event: PermissionEvent): PermissionState {
  const { purpose, decision: status, at, source, version } = event;
  const entry = { status, at, source, version };
  const state: PermissionState = { lastGlobalAt: current?.lastGlobalAt ?? null };
  for (const key of ['turnos', 'pedidos'] as const) {
    const prior = current?.[key];
    if ((purpose === 'all' || purpose === key) && supersedes(prior, entry)) state[key] = entry;
    else if (prior) state[key] = prior;
  }
  if (purpose === 'all' && (!state.lastGlobalAt || at > state.lastGlobalAt)) state.lastGlobalAt = at;
  return state;
}

export function permissionsOf(state: PermissionState | null): Permissions {
  if (!state) return { blockedAt: null };
  const { turnos, pedidos, lastGlobalAt } = state;
  const granted = [turnos, pedidos].some(item => item?.status === 'granted' && (!lastGlobalAt || item.at > lastGlobalAt));
  return { blockedAt: granted ? null : lastGlobalAt, ...(turnos && { turnos }), ...(pedidos && { pedidos }) };
}
