import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { ContactLookupDto, ContactRevocationDto, WhatsAppPermissionController } from './whatsapp-permission.controller';

const pipe = new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory,
});
const phone = '+12025550123';

describe('WhatsApp messaging permissions endpoints', () => {
  it('exposes only non-cacheable lookups and revocations for the active administrator', () => {
    const controller = WhatsAppPermissionController;
    assert.equal(Reflect.getMetadata('path', controller), 'business-setup/businesses/:businessId/integrations/whatsapp/permissions');
    const guards: Function[] = Reflect.getMetadata('__guards__', controller);
    assert.deepEqual(guards.map(guard => guard.name), ['AuthenticationGuard', 'BusinessAdminGuard', 'BusinessAdministeredGuard']);
    assert.deepEqual(Reflect.getMetadata('__interceptors__', controller), [NoStoreInterceptor]);
    for (const method of ['lookup', 'revoke'] as const) {
      assert.equal(Reflect.getMetadata('method', controller.prototype[method]), RequestMethod.POST);
      assert.equal(Reflect.getMetadata('path', controller.prototype[method]), method);
      assert.equal(Reflect.getMetadata('__httpCode__', controller.prototype[method]), 200);
    }
  });

  it('rejects malformed contacts, grants, client-provided dates and actor or source overrides', async () => {
    const lookup = (value: unknown) => pipe.transform(value, { type: 'body', metatype: ContactLookupDto });
    const revoke = (value: unknown) => pipe.transform(value, { type: 'body', metatype: ContactRevocationDto });
    assert.equal((await lookup({ phone })).phone, phone);
    for (const purpose of ['turnos', 'pedidos', 'all']) assert.equal((await revoke({ phone, purpose })).purpose, purpose);
    for (const invalid of [null, '123', '12025550123', '+1 202 555 0123', [phone], { $gt: '' }]) {
      await assert.rejects(lookup({ phone: invalid }), BadRequestException);
      await assert.rejects(revoke({ phone: invalid, purpose: 'all' }), BadRequestException);
    }
    for (const purpose of [null, 'unknown', 'marketing', ['pedidos']]) await assert.rejects(revoke({ phone, purpose }), BadRequestException);
    for (const key of ['granted', 'decision', 'businessId', 'email', 'actor', 'at', 'source', 'reference']) {
      await assert.rejects(revoke({ phone, purpose: 'all', [key]: 'forged' }), BadRequestException);
    }
  });
});
