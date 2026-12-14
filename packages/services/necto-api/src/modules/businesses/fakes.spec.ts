import { randomUUID } from 'node:crypto';
import type { Business, BusinessProfile, BusinessStatus } from './domain/business';
import {
  BusinessRepository,
  type BusinessChange,
  type BusinessSupportPatch,
  type IdempotencyMark,
  type ListQuery,
  type NewBusiness,
  type StoredBusinessSupportReceipt,
} from './domain/business.repository';
import { BusinessCreationTransferredError, IdempotencyKeyReusedError } from './domain/errors';

interface Stored extends Business {
  idempotencyKey: string;
  creationOwnerId: string;
  fingerprint: string;
  bossHistory: Array<{ assignmentId: string; email: string }>;
  deletedAt: Date | null;
  deletedBy: string | null;
  supportReceipts: StoredBusinessSupportReceipt[];
}

/** In-memory repository with the same rules as the MongoDB one: owner scoping, idempotency, version checks and soft delete. */
export class InMemoryBusinessRepository extends BusinessRepository {
  readonly items = new Map<string, Stored>();
  /** When true, the next update finds the business already changed by someone else. */
  raceOnce = false;

  async insert(business: NewBusiness, mark: IdempotencyMark) {
    const existing = [...this.items.values()].find((item) => item.creationOwnerId === business.ownerId && item.idempotencyKey === mark.key);
    if (existing) {
      if (existing.fingerprint !== mark.fingerprint) throw new IdempotencyKeyReusedError();
      if (existing.ownerId !== business.ownerId) throw new BusinessCreationTransferredError();
      return { business: this.copy(existing), created: false };
    }
    const now = new Date();
    const stored: Stored = {
      id: randomUUID().replace(/-/g, '').slice(0, 24),
      ownerId: business.ownerId,
      ...business.profile,
      status: 'active',
      boss: business.boss,
      version: 1,
      createdAt: now,
      updatedAt: now,
      idempotencyKey: mark.key,
      creationOwnerId: business.ownerId,
      fingerprint: mark.fingerprint,
      bossHistory: [],
      deletedAt: null,
      deletedBy: null,
      supportReceipts: [],
    };
    this.items.set(stored.id, stored);
    return { business: this.copy(stored), created: true };
  }

  async findOwned(ownerId: string, id: string) {
    const item = this.items.get(id);
    return item && item.ownerId === ownerId && item.deletedAt === null ? this.copy(item) : null;
  }

  async findById(id: string) {
    const item = this.items.get(id);
    return item && item.deletedAt === null ? this.copy(item) : null;
  }

  async findActiveByBossEmail(email: string) {
    return [...this.items.values()]
      .filter((item) => item.status === 'active' && item.boss.email === email && item.deletedAt === null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((item) => this.copy(item));
  }
  async list(ownerId: string, query: ListQuery) {
    const text = query.q?.toLowerCase();
    const matching = [...this.items.values()]
      .filter((item) => item.ownerId === ownerId && item.deletedAt === null)
      .filter((item) => !query.category || item.category === query.category)
      .filter((item) => !query.status || item.status === query.status)
      .filter((item) => !text || [item.name, item.boss.name, item.boss.email, item.address ?? ''].some((field) => field.toLowerCase().includes(text)))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (query.page - 1) * query.pageSize;
    return { items: matching.slice(start, start + query.pageSize).map((item) => this.copy(item)), total: matching.length };
  }

  async listSupportOwned(ownerId: string) {
    return [...this.items.values()].filter((item) => item.ownerId === ownerId && item.deletedAt === null)
      .map((item) => ({
        id: item.id, ownerId, name: item.name, active: item.status === 'active', version: item.version,
        contactEmail: item.supportEmail, administrator: { name: item.boss.name, email: item.boss.email },
      }));
  }

  async findSupportReceipt(businessId: string, operationId: string) {
    return this.items.get(businessId)?.supportReceipts.find((receipt) => receipt.operationId === operationId) ?? null;
  }

  async applySupportPatch(patch: BusinessSupportPatch, receipt: StoredBusinessSupportReceipt) {
    const item = this.items.get(receipt.before.id);
    if (!item || item.ownerId !== receipt.before.ownerId || item.deletedAt !== null) return null;
    if (item.version !== receipt.before.version || item.supportReceipts.some((stored) => stored.operationId === receipt.operationId)) return null;
    if (patch.ownerId !== undefined) item.ownerId = patch.ownerId;
    if (patch.supportEmail !== undefined) item.supportEmail = patch.supportEmail;
    if (patch.boss) item.boss = patch.boss;
    if (patch.revokedBoss) item.bossHistory.push(patch.revokedBoss);
    item.version += 1;
    item.updatedAt = receipt.appliedAt;
    item.supportReceipts.push(receipt);
    return this.copy(item);
  }

  async updateOwned(ownerId: string, id: string, expectedVersion: number, change: BusinessChange) {
    const item = this.items.get(id);
    if (!item || item.ownerId !== ownerId || item.deletedAt !== null) return null;
    if (this.raceOnce) {
      this.raceOnce = false;
      item.version += 1;
    }
    if (item.version !== expectedVersion) return null;
    Object.assign(item, change.profile, { boss: change.boss, version: item.version + 1, updatedAt: new Date() });
    if (change.revokedBoss) item.bossHistory.push({ assignmentId: change.revokedBoss.assignmentId, email: change.revokedBoss.email });
    return this.copy(item);
  }

  async findAdministered(bossEmail: string, id: string) {
    const item = this.items.get(id);
    return item && item.status === 'active' && item.boss.email === bossEmail && item.deletedAt === null ? this.copy(item) : null;
  }

  async updateAdministered(bossEmail: string, id: string, patch: Partial<BusinessProfile>) {
    const item = this.items.get(id);
    if (!item || item.status !== 'active' || item.boss.email !== bossEmail || item.deletedAt !== null) return null;
    Object.assign(item, patch, { version: item.version + 1, updatedAt: new Date() });
    return this.copy(item);
  }

  async setStatus(ownerId: string, id: string, status: BusinessStatus) {
    const item = this.items.get(id);
    if (!item || item.ownerId !== ownerId || item.deletedAt !== null) return null;
    item.status = status;
    item.version += 1;
    return this.copy(item);
  }

  async softDelete(ownerId: string, id: string, expectedVersion: number, deletedAt: Date, deletedBy: string) {
    const item = this.items.get(id);
    if (!item || item.ownerId !== ownerId || item.deletedAt !== null) return false;
    if (this.raceOnce) {
      this.raceOnce = false;
      item.version += 1;
    }
    if (item.version !== expectedVersion) return false;
    item.status = 'paused';
    item.deletedAt = deletedAt;
    item.deletedBy = deletedBy;
    item.version += 1;
    item.updatedAt = deletedAt;
    return true;
  }

  private copy(item: Stored): Business {
    const {
      idempotencyKey: _key,
      creationOwnerId: _creator,
      fingerprint: _fingerprint,
      bossHistory: _history,
      deletedAt: _deletedAt,
      deletedBy: _deletedBy,
      supportReceipts: _supportReceipts,
      ...business
    } = item;
    return { ...business, modules: [...business.modules], boss: { ...business.boss } };
  }
}
