import { describe, expect, it } from "vitest";
import { initialResponsibility, isOwnerAdmin } from "./ownerAccess";

const owner = { username: "ana", email: "ana@example.test" };
const boss = { name: "Ana", email: " ANA@example.test ", assignedAt: "2026-01-01" };
const delegate = { ...boss, name: "Alex", email: "alex@example.test" };

describe("owner administration", () => {
  it("prefills the authenticated account on creation", () => {
    expect(initialResponsibility(undefined, owner)).toEqual({ self: true, boss: { name: owner.username, email: owner.email } });
    expect(initialResponsibility(undefined, null)).toEqual({ self: false, boss: null });
  });

  it("selects self only for the current assignment when editing", () => {
    expect(initialResponsibility({ boss }, owner).self).toBe(true);
    expect(initialResponsibility({ boss: delegate }, owner)).toEqual({ self: false, boss: { name: delegate.name, email: delegate.email } });
  });

  it("shows the shortcut only for the active business assigned to the owner", () => {
    expect(isOwnerAdmin({ status: "active", boss }, owner.email)).toBe(true);
    expect(isOwnerAdmin({ status: "paused", boss }, owner.email)).toBe(false);
    expect(isOwnerAdmin({ status: "active", boss: delegate }, owner.email)).toBe(false);
    expect(isOwnerAdmin({ status: "active", boss }, null)).toBe(false);
  });
});
