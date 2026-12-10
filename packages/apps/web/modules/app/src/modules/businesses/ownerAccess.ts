import type { Business } from "./types";

type OwnerIdentity = { username: string; email: string };

function sameEmail(left: string, right?: string | null): boolean {
  return Boolean(right?.trim()) && left.trim().toLowerCase() === right?.trim().toLowerCase();
}

export function isOwnerAdmin(business: Pick<Business, "status" | "boss">, email?: string | null): boolean {
  return business.status === "active" && sameEmail(business.boss.email, email);
}

export function initialResponsibility(business: Pick<Business, "boss"> | undefined, owner: OwnerIdentity | null) {
  const self = Boolean(owner && (!business || sameEmail(business.boss.email, owner.email)));
  const boss = self && owner ? { name: owner.username, email: owner.email } : business?.boss ?? null;
  return { self, boss: boss && { name: boss.name, email: boss.email } };
}
