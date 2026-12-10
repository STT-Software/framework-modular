import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA, HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { validate } from 'class-validator';
import type { CookieOptions, Request, Response } from 'express';
import { SuperAdminGuard } from '../../../platform/security/super-admin.guard';
import { OwnerSessionService } from '../application/owner-session.service';
import { BusinessNotAdministeredError, SessionExpiredError } from '../domain/errors';
import { aBusiness, setupAdminAccess } from '../fakes.spec';
import { AdminAccessController } from './admin-access.controller';
import { OperatesModule, OperatorModuleGuard, type AdminRequest } from './business-admin.guards';
import { OwnerSessionDto } from './dto/admin-access.dto';
import { SESSION_COOKIE } from './session-cookie';

function fixture() {
  const world = setupAdminAccess();
  const { business, directory, sessions } = world;
  const account = { id: business.ownerId, email: business.boss.email.toUpperCase(), username: 'owner' };
  const service = new OwnerSessionService({ findById: async (id) => id === account.id ? account : null }, directory, sessions);
  return { ...world, service, account };
}

function contextFor(request: Partial<AdminRequest>, handler: () => void): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => handler, getClass: () => class {} } as unknown as ExecutionContext;
}

describe('business session from the owner workspace', () => {
  it('returns a scoped grant and a non-persistent HttpOnly cookie, replacing the previous cookie', async () => {
    const w = fixture();
    const previous = await w.sessions.start({ email: 'previous@example.test', remember: true });
    w.directory.businesses.set('second', aBusiness({ id: 'second' }));
    const controller = new AdminAccessController(w.login, w.sessions, w.administered, w.grants, w.policy, w.service);
    const method = AdminAccessController.prototype.fromOwner;
    assert.equal(Reflect.getMetadata(HTTP_CODE_METADATA, method), 200);
    assert.ok(Reflect.getMetadata(GUARDS_METADATA, method).includes(SuperAdminGuard));
    let cookie: string | undefined;
    const response = { cookie(name: string, value: string, options: CookieOptions) {
      assert.equal(name, SESSION_COOKIE);
      assert.equal(options.httpOnly, true);
      assert.equal(options.maxAge, undefined);
      cookie = value;
    } } as unknown as Response;
    const request = { headers: { cookie: SESSION_COOKIE + '=' + previous.cookieValue } } as Request;
    const grant = await controller.fromOwner({ role: 'superadmin', userId: w.account.id }, { businessId: w.business.id }, request, response);
    assert.ok(grant.accessToken);
    assert.deepEqual(grant.admin, { email: w.business.boss.email, remember: false });
    assert.deepEqual(grant.accesses.map(a => [a.role, a.businessId]), [['admin', w.business.id]]);
    assert.deepEqual(grant.businesses.map(b => b.id), [w.business.id]);
    assert.deepEqual((await w.sessions.refresh(cookie)).accesses, grant.accesses);
    assert.equal(await w.sessions.resolveCookie(previous.cookieValue), null);
    const session = await w.sessions.requireCookie(cookie);
    await assert.rejects(w.sessions.requireActive(session.id, session.email, 'second'), BusinessNotAdministeredError);
    await assert.rejects(w.sessions.requireActive(session.id, session.email, w.business.id, 'operator'), BusinessNotAdministeredError);
    w.directory.businesses.set(w.business.id, aBusiness({ boss: { ...w.business.boss, email: 'delegate@example.test' } }));
    await assert.rejects(w.sessions.requireActive(session.id, session.email), SessionExpiredError);
    await assert.rejects(w.sessions.refresh(cookie), SessionExpiredError);
  });

  it('refuses delegated or paused businesses before touching a previous session', async () => {
    const w = fixture();
    const previous = await w.sessions.start({ email: 'prior@example.test', remember: false });
    w.directory.businesses.set(w.business.id, aBusiness({ boss: { ...w.business.boss, email: 'delegate@example.test' } }));
    await assert.rejects(w.service.enter(w.account.id, w.business.id, previous.cookieValue), { kind: 'forbidden', code: 'not-assigned-boss' });
    w.directory.businesses.set(w.business.id, aBusiness({ status: 'paused' }));
    await assert.rejects(w.service.enter(w.account.id, w.business.id, previous.cookieValue), { kind: 'forbidden', code: 'business-paused' });
    assert.ok(await w.sessions.resolveCookie(previous.cookieValue));
  });

  it('returns the same not-found error for missing and foreign businesses, and rejects missing accounts', async () => {
    const w = fixture();
    await assert.rejects(w.service.enter('missing-account', w.business.id), { kind: 'unauthenticated' });
    await assert.rejects(w.service.enter(w.account.id, 'missing'), { kind: 'not-found' });
    w.directory.businesses.set(w.business.id, aBusiness({ ownerId: 'other-owner' }));
    await assert.rejects(w.service.enter(w.account.id, w.business.id), { kind: 'not-found' });
  });

  it('requires a business ID and rejects client-supplied email', async () => {
    const errors = await validate(Object.assign(new OwnerSessionDto(), { businessId: ' ', email: 'ignored@example.test' }), {
      whitelist: true, forbidNonWhitelisted: true,
    });
    assert.deepEqual(errors.map(e => e.property).sort(), ['businessId', 'email']);
  });

  it('rolls back the new session via endById when grant or replacing the previous session fails', async () => {
    const wGrantFail = fixture();
    const previous = await wGrantFail.sessions.start({ email: 'prior@example.test', remember: false });
    wGrantFail.sessions.grant = async () => {
      throw new Error('token signing failed');
    };
    await assert.rejects(wGrantFail.service.enter(wGrantFail.account.id, wGrantFail.business.id, previous.cookieValue), /token signing failed/);
    const createdAfterGrantFail = [...wGrantFail.sessionRepository.items.values()].filter((s) => s.id !== previous.session.id);
    assert.equal(createdAfterGrantFail.length, 1);
    assert.equal(createdAfterGrantFail[0].revokedReason, 'replaced');
    assert.ok(createdAfterGrantFail[0].revokedAt instanceof Date);
    assert.ok(await wGrantFail.sessions.resolveCookie(previous.cookieValue), 'previous session remains active when grant fails');

    const wReplaceFail = fixture();
    wReplaceFail.sessions.endByCookie = async () => {
      throw new Error('replace failed');
    };
    await assert.rejects(wReplaceFail.service.enter(wReplaceFail.account.id, wReplaceFail.business.id, 'stale-cookie'), /replace failed/);
    const createdAfterReplaceFail = [...wReplaceFail.sessionRepository.items.values()];
    assert.equal(createdAfterReplaceFail.length, 1);
    assert.equal(createdAfterReplaceFail[0].revokedReason, 'replaced');
    assert.ok(createdAfterReplaceFail[0].revokedAt instanceof Date);
  });

  it('OperatorModuleGuard rejects a session scoped with ownerBusinessId even when the email is also an operator', async () => {
    const w = fixture();
    w.directory.set({ ...w.business, modules: ['turnos'] });
    w.memberSource.assign(w.business.boss.email, {
      businessId: w.business.id,
      moduleId: 'turnos',
      role: 'operator',
      personName: w.business.boss.name,
    });
    const { started } = await w.service.enter(w.account.id, w.business.id);
    class Route {
      @OperatesModule('turnos')
      handle() {}
    }
    const guard = new OperatorModuleGuard(new Reflector(), w.grants);
    await assert.rejects(
      guard.canActivate(contextFor({ adminSession: started.session, params: { businessId: w.business.id } }, Route.prototype.handle)),
      ForbiddenException,
    );
  });

  it('scopes AccessGrantsService.list and listBusinesses strictly to ownerBusinessId with role admin', async () => {
    const w = fixture();
    const mixedCaseBossEmail = `  ${w.business.boss.email.toUpperCase()}  `;
    w.directory.set({ ...w.business, modules: ['turnos'], boss: { ...w.business.boss, email: mixedCaseBossEmail } });
    w.directory.set(aBusiness({ id: 'b'.repeat(24), name: 'Segundo negocio', modules: ['turnos'], boss: { ...w.business.boss, assignmentId: 'a2' } }));
    w.memberSource.assign(w.business.boss.email, {
      businessId: w.business.id,
      moduleId: 'turnos',
      role: 'operator',
      personName: w.business.boss.name,
    });
    w.memberSource.assign(w.business.boss.email, {
      businessId: 'b'.repeat(24),
      moduleId: 'turnos',
      role: 'operator',
      personName: w.business.boss.name,
    });

    const scopedGrants = await w.grants.list(w.business.boss.email, w.business.id);
    assert.equal(scopedGrants.length, 1);
    assert.equal(scopedGrants[0].businessId, w.business.id);
    assert.equal(scopedGrants[0].role, 'admin');

    const { started } = await w.service.enter(w.account.id, w.business.id);
    const controller = new AdminAccessController(w.login, w.sessions, w.administered, w.grants, w.policy, w.service);
    const listed = await controller.listBusinesses({ adminSession: started.session } as AdminRequest);
    assert.deepEqual(listed.businesses.map((item) => item.id), [w.business.id]);
  });

  it('rejects entry with not-found and invalidates an open owner session once the business is soft-deleted', async () => {
    const w = fixture();
    const { started } = await w.service.enter(w.account.id, w.business.id);

    // Soft-deleted businesses are filtered out by BusinessDirectory (`deletedAt: null`).
    w.directory.businesses.delete(w.business.id);

    await assert.rejects(w.service.enter(w.account.id, w.business.id), { kind: 'not-found' });
    await assert.rejects(w.sessions.requireActive(started.session.id, started.session.email, w.business.id), SessionExpiredError);
    await assert.rejects(w.sessions.refresh(started.cookieValue), SessionExpiredError);
  });
});
