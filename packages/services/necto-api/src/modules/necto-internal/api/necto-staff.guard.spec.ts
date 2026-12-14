import assert from 'node:assert/strict';
import type { IncomingHttpHeaders } from 'node:http';
import type { Socket } from 'node:net';
import { describe, it } from 'node:test';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { validateEnv } from '../../../platform/config/env.validation';
import type { AuthenticatedUser } from '../../../platform/security/authenticated-user';
import { AuthenticationGuard } from '../../../platform/security/authentication.guard';
import { TokenService } from '../../../platform/security/token.service';
import { LOCAL_STAFF_ID } from '../domain/local-staff';
import { NectoStaffGuard, type NectoStaffRequest } from './necto-staff.guard';

const STAFF = { id: '65a1b2c3d4e5f60718293a4b', username: 'necto-staff', email: 'staff@necto.test' };
const USER = { userId: STAFF.id, role: 'superadmin' } as const;
const TOKENS = new TokenService(new JwtService({ secret: 'a'.repeat(32) }));
const AUTHENTICATION = new AuthenticationGuard(TOKENS);
const ACCOUNTS = { findById: async () => STAFF };

function contextFor(request: Partial<NectoStaffRequest>) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

function requestFrom(headers: IncomingHttpHeaders = {}, remoteAddress = '127.0.0.1'): Partial<NectoStaffRequest> {
  return { headers, socket: { remoteAddress } as Socket };
}

async function signedRequest(user: AuthenticatedUser) {
  return requestFrom({ authorization: `Bearer ${await TOKENS.issue(user)}` });
}

describe('Necto internal staff authorization', () => {
  const config = new ConfigService({ NECTO_STAFF_ACCOUNT_IDS: STAFF.id, NECTO_INTERNAL_LOCAL_ACCESS: 'false' });
  const guard = new NectoStaffGuard(config, ACCOUNTS, AUTHENTICATION);

  it('requires an authenticated SuperAdmin on the account allowlist', async () => {
    await assert.rejects(guard.canActivate(contextFor(requestFrom())), UnauthorizedException);
    const customer = await signedRequest({ ...USER, userId: 'other' });
    await assert.rejects(guard.canActivate(contextFor(customer)), ForbiddenException);
    const businessAdmin = await signedRequest({ ...USER, role: 'business-admin', sessionId: 'any' });
    await assert.rejects(guard.canActivate(contextFor(businessAdmin)), ForbiddenException);
    const request = await signedRequest(USER);
    assert.equal(await guard.canActivate(contextFor(request)), true);
    assert.deepEqual(request.nectoStaff, STAFF);
  });

  it('fails closed with no allowlist or if the allowlisted account no longer exists', async () => {
    const noAllowlist = new NectoStaffGuard(new ConfigService({ NECTO_STAFF_ACCOUNT_IDS: '', NECTO_INTERNAL_LOCAL_ACCESS: 'false' }), ACCOUNTS, AUTHENTICATION);
    await assert.rejects(noAllowlist.canActivate(contextFor(await signedRequest(USER))), ForbiddenException);
    const missingAccount = new NectoStaffGuard(config, { findById: async () => null }, AUTHENTICATION);
    await assert.rejects(missingAccount.canActivate(contextFor(await signedRequest(USER))), ForbiddenException);
  });

  it('validates staff configuration by immutable ID and rejects emails and partial lists', () => {
    const env = { MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'j'.repeat(32), OTP_SECRET: 'o'.repeat(32) };
    assert.doesNotThrow(() => validateEnv(env));
    assert.doesNotThrow(() => validateEnv({ ...env, NECTO_STAFF_ACCOUNT_IDS: `${STAFF.id}, ${'a'.repeat(24)}` }));
    for (const value of [STAFF.email, `${STAFF.id},`, 'abc']) {
      assert.throws(() => validateEnv({ ...env, NECTO_STAFF_ACCOUNT_IDS: value }), /NECTO_STAFF_ACCOUNT_IDS/);
    }
  });
});

describe('Necto internal local development access', () => {
  const local = { NODE_ENV: 'development', NECTO_INTERNAL_LOCAL_ACCESS: 'true', NECTO_STAFF_ACCOUNT_IDS: '' };
  const guard = new NectoStaffGuard(new ConfigService(local), ACCOUNTS, AUTHENTICATION);

  it('allows a local request or its Vite loopback proxy with an auditable local actor', async () => {
    const direct = requestFrom({ host: '127.0.0.1:8080' });
    const vite = requestFrom({
      host: 'localhost:6020',
      origin: 'http://localhost:6020',
      'sec-fetch-site': 'same-origin',
      'x-forwarded-for': '::1, ::ffff:127.0.0.1',
      'x-forwarded-host': 'localhost:6020',
      authorization: 'Bearer stale-token',
    });
    for (const request of [direct, vite]) {
      assert.equal(await guard.canActivate(contextFor(request)), true);
      assert.equal(request.nectoStaff?.id, LOCAL_STAFF_ID);
      assert.equal(request.user, undefined);
    }
  });

  it('denies direct access from nonlocal peers, origins, hosts or forwarded hops', async () => {
    const host = 'localhost:6020';
    const requests = [
      requestFrom({ host }, '192.168.1.10'),
      requestFrom({ host: 'dev.example.test' }),
      requestFrom({ host, 'x-forwarded-for': '127.0.0.1, 192.168.1.10' }),
      requestFrom({ host, 'x-forwarded-host': 'dev.example.test' }),
      requestFrom({ host, 'x-real-ip': '192.168.1.10' }),
      requestFrom({ host, forwarded: 'for=192.168.1.10' }),
      requestFrom({ host, origin: 'https://example.test' }),
      requestFrom({ host, 'sec-fetch-site': 'cross-site' }),
    ];
    for (const request of requests) {
      await assert.rejects(guard.canActivate(contextFor(request)), UnauthorizedException);
      assert.equal(request.nectoStaff, undefined);
    }
  });

  it('requires the explicit flag and development environment', async () => {
    const config = new ConfigService({ ...local, NODE_ENV: 'production' });
    const productionGuard = new NectoStaffGuard(config, ACCOUNTS, AUTHENTICATION);
    await assert.rejects(productionGuard.canActivate(contextFor(requestFrom({ host: 'localhost:6020' }))), UnauthorizedException);
    const env = { ...local, MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'j'.repeat(32), OTP_SECRET: 'o'.repeat(32) };
    assert.doesNotThrow(() => validateEnv(env));
    assert.throws(() => validateEnv({ ...env, NODE_ENV: 'production' }), /requires NODE_ENV=development/);
    assert.throws(() => validateEnv({ ...env, NECTO_INTERNAL_LOCAL_ACCESS: 'yes' }), /must be true or false/);
  });
});
