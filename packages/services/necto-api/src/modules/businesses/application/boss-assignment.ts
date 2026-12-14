import { randomUUID } from 'node:crypto';
import { EventBus } from '../../../platform/events/event-bus';
import { normalizeEmail } from '../../../platform/text/normalize';
import type { BossAssignment, BossInput, Business, RevokedBossAssignment } from '../domain/business';
import { BossAssigned } from '../domain/events';

export function newBossAssignment({ name, email }: BossInput, at: Date): BossAssignment {
  return { assignmentId: randomUUID(), name: name.trim(), email: normalizeEmail(email), assignedAt: at };
}

export function planBossChange(current: BossAssignment, next: BossInput, at: Date): {
  boss: BossAssignment;
  revokedBoss: RevokedBossAssignment | null;
} {
  if (normalizeEmail(next.email) === current.email) {
    return { boss: { ...current, name: next.name.trim() }, revokedBoss: null };
  }
  return { boss: newBossAssignment(next, at), revokedBoss: { ...current, revokedAt: at } };
}

export function announceBoss(
  events: EventBus, business: Business, replacedAssignmentId: string | null, notifyBoss = true,
): Promise<void> {
  return events.publish(new BossAssigned(
    business.id, business.name, business.ownerId, business.boss.assignmentId, business.boss.name, business.boss.email,
    replacedAssignmentId, notifyBoss,
  ));
}
