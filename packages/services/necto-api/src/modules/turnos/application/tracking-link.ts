import { newLinkToken } from '../domain/private-link';
import type { TrackingKey, TrackingRepository } from '../domain/tracking';

/** The raw token is returned once, only its hash is stored. */
export async function issueTrackingLink(repository: TrackingRepository, key: TrackingKey, now: Date) {
  const { token, hash } = newLinkToken();
  const expiresAt = new Date(now.getTime() + 24 * 3600_000);
  await repository.saveLink(key, hash, expiresAt);
  return { token, expiresAt: expiresAt.toISOString() };
}
