import { Injectable } from '@nestjs/common';
import { EventBus } from '../../../platform/events/event-bus';
import { Clock } from '../../../platform/time/clock';
import type { Business, BusinessDraft, BusinessProfile, BusinessStatus } from '../domain/business';
import { BusinessRepository, type ListQuery } from '../domain/business.repository';
import { BusinessNotFoundError, BusinessDeleteConfirmationError, ConcurrentModificationError } from '../domain/errors';
import { BusinessDeleted } from '../domain/events';
import { isBusinessModuleAvailable } from '../domain/catalog';
import { normalizeEmail } from '../../../platform/text/normalize';
import { announceBoss, newBossAssignment, planBossChange } from './boss-assignment';
import { toCsv } from './csv';
import { fingerprintOf } from './fingerprint';

export interface CreatedBusiness {
  business: Business;
  /** True when this call created it; false when it was a repeat of an earlier request with the same key. */
  created: boolean;
}

/** Hard cap for one CSV export, so a huge directory cannot exhaust the server. */
const EXPORT_LIMIT = 10_000;

const CSV_HEADER = [
  'Nombre comercial', 'Razón social', 'NIT / ID fiscal', 'Teléfono', 'Dirección', 'Correo de asistencia', 'Sitio web',
  'Categoría', 'Moneda', 'Zona horaria', 'Módulos', 'Estado', 'Jefe', 'Correo del jefe', 'Creado',
] as const;

/** Creating, listing, editing, pausing, deleting and exporting the businesses of a super admin. */
@Injectable()
export class BusinessService {
  constructor(
    private readonly businesses: BusinessRepository,
    private readonly events: EventBus,
    private readonly clock: Clock,
  ) {}

  /**
   * Creates a business with its boss. Safe to repeat: the same owner and Idempotency-Key return the same
   * business instead of a second one (double click, retry after a timeout).
   */
  async create(ownerId: string, draft: BusinessDraft, idempotencyKey: string): Promise<CreatedBusiness> {
    const boss = newBossAssignment(draft.boss, this.clock.now());
    const { business, created } = await this.businesses.insert(
      { ownerId, profile: this.canonicalProfile(draft.profile), boss },
      { key: idempotencyKey, fingerprint: fingerprintOf({ ...draft, boss: { ...draft.boss, email: normalizeEmail(draft.boss.email) } }) },
    );
    // Only a real creation tells the world a boss was assigned; a repeated request must not send a second invitation.
    if (created) await announceBoss(this.events, business, null);
    return { business, created };
  }

  async list(ownerId: string, query: ListQuery): Promise<{ items: Business[]; total: number }> {
    return this.businesses.list(ownerId, query);
  }

  async get(ownerId: string, id: string): Promise<Business> {
    return this.requireOwned(ownerId, id);
  }

  /**
   * Edits the profile, the modules and the boss, keeping the same id. A different boss email replaces the boss:
   * the previous assignment stops being valid at once. The same email only updates the boss's name.
   */
  async update(ownerId: string, id: string, draft: BusinessDraft): Promise<Business> {
    const current = await this.requireOwned(ownerId, id);
    const { boss, revokedBoss } = planBossChange(current.boss, draft.boss, this.clock.now());

    // The owner only edits visible assignments. Keep the rest in the same version-checked write.
    const hidden = current.modules.filter((id) => !isBusinessModuleAvailable(id));
    const updated = await this.businesses.updateOwned(ownerId, id, current.version, {
      profile: this.canonicalProfile({ ...draft.profile, modules: [...draft.profile.modules, ...hidden] }),
      boss,
      revokedBoss,
    });
    if (!updated) throw new ConcurrentModificationError();

    if (revokedBoss) await announceBoss(this.events, updated, revokedBoss.assignmentId);
    return updated;
  }

  pause(ownerId: string, id: string): Promise<Business> {
    return this.changeStatus(ownerId, id, 'paused');
  }

  /** Resuming does not bring back a replaced boss or any expired code: it only lifts the pause. */
  resume(ownerId: string, id: string): Promise<Business> {
    return this.changeStatus(ownerId, id, 'active');
  }

  /**
   * Soft deletes the business. Deleting is destructive and hides the business from the directory and from every
   * module, so the owner must confirm it by typing its exact name. The document stays in MongoDB for audit.
   */
  async delete(ownerId: string, id: string, confirmName: string): Promise<void> {
    const current = await this.requireOwned(ownerId, id);
    if (confirmName.trim() !== current.name.trim()) throw new BusinessDeleteConfirmationError();

    const deletedAt = this.clock.now();
    const deleted = await this.businesses.softDelete(ownerId, id, current.version, deletedAt, ownerId);
    if (!deleted) throw new ConcurrentModificationError();

    await this.events.publish(new BusinessDeleted(current.id, current.name, current.ownerId, deletedAt));
  }

  async exportCsv(ownerId: string, filters: Pick<ListQuery, 'q' | 'category' | 'status'>): Promise<string> {
    const { items } = await this.businesses.list(ownerId, { ...filters, page: 1, pageSize: EXPORT_LIMIT });
    return toCsv(
      CSV_HEADER,
      items.map((business) => [
        business.name,
        business.legalName ?? '',
        business.taxId ?? '',
        business.phone ?? '',
        business.address ?? '',
        business.supportEmail ?? '',
        business.website ?? '',
        business.category === 'other' ? (business.categoryOther ?? 'other') : business.category,
        business.currency,
        business.timezone,
        business.modules.filter(isBusinessModuleAvailable).join(' '),
        business.status,
        business.boss.name,
        business.boss.email,
        business.createdAt.toISOString(),
      ]),
    );
  }

  private async changeStatus(ownerId: string, id: string, status: BusinessStatus): Promise<Business> {
    const business = await this.businesses.setStatus(ownerId, id, status);
    if (!business) throw new BusinessNotFoundError();
    return business;
  }

  private async requireOwned(ownerId: string, id: string): Promise<Business> {
    const business = await this.businesses.findOwned(ownerId, id);
    if (!business) throw new BusinessNotFoundError();
    return business;
  }

  /** "Other" is the only category that keeps its own text. */
  private canonicalProfile(profile: BusinessProfile): BusinessProfile {
    return { ...profile, categoryOther: profile.category === 'other' ? profile.categoryOther : null };
  }
}
