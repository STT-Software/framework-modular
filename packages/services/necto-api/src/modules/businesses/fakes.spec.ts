import { randomUUID } from 'node:crypto';
import type { Business, BusinessProfile, BusinessStatus } from './domain/business';
import {
  BusinessRepository,
  type BusinessChange,
  type IdempotencyMark,
  type ListQuery,
  type NewBusiness,
} from './domain/business.repository';
import { IdempotencyKeyReusedError } from './domain/errors';

interface Stored extends Business {
  idempotencyKey: string;
  fingerprint: string;
  bossHistory: Array<{ assignmentId: string; email: string }>;
  deletedAt: Date | null;
  deletedBy: string | null;
}

/** In-memory repository with the same rules as the MongoDB one: owner scoping, idempotency, version checks and soft delete. */
export class InMemoryBusinessRepository extends BusinessRepository {
  readonly items = new Map<string, Stored>();
  /** When true, the next update finds the business already changed by someone else. */
  raceOnce = false;

  async insert(business: NewBusiness, mark: IdempotencyMark) {
    const existing = [...this.items.values()].find((item) => item.ownerId === business.ownerId && item.idempotencyKey === mark.key);
    if (existing) {
      if (existing.fingerprint !== mark.fingerprint) throw new IdempotencyKeyReusedError();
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
      fingerprint: mark.fingerprint,
      bossHistory: [],
      deletedAt: null,
      deletedBy: null,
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
      fingerprint: _fingerprint,
      bossHistory: _history,
      deletedAt: _deletedAt,
      deletedBy: _deletedBy,
      ...business
    } = item;
    return { ...business, modules: [...business.modules], boss: { ...business.boss } };
  }
}
