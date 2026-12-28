import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AuthenticationGuard } from '../../../platform/security/authentication.guard';
import { BusinessAdminGuard, BusinessAdministeredGuard } from '../../business-access/api/business-admin.guards';
import { WhatsAppDemoDto } from './dto/whatsapp-demo.dto';
import { WhatsAppDemoController } from './whatsapp-demo.controller';

const pipe = new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory,
});
const parse = (body: unknown) => pipe.transform(body, { type: 'body', metatype: WhatsAppDemoDto });

describe('WhatsApp demo endpoints', () => {
  it('uses the same non-cacheable administrator-only route for reading and changing settings', () => {
    assert.equal(Reflect.getMetadata('path', WhatsAppDemoController), 'business-setup/businesses/:businessId/integrations/whatsapp');
    assert.deepEqual(Reflect.getMetadata('__guards__', WhatsAppDemoController), [AuthenticationGuard, BusinessAdminGuard, BusinessAdministeredGuard]);
    assert.deepEqual(Reflect.getMetadata('__interceptors__', WhatsAppDemoController), [NoStoreInterceptor]);
    assert.equal(Reflect.getMetadata('method', WhatsAppDemoController.prototype.get), RequestMethod.GET);
    assert.equal(Reflect.getMetadata('method', WhatsAppDemoController.prototype.change), RequestMethod.POST);
    assert.equal(Reflect.getMetadata('__httpCode__', WhatsAppDemoController.prototype.change), 200);
  });

  it('requires an integer version, known action, typed event settings and no extra fields', async () => {
    const connect = { action: 'connect', version: 0 };
    const save = { action: 'save-event', version: 1, eventId: 'order-ready', text: 'Hola', enabled: false };
    assert.ok(await parse(connect) instanceof WhatsAppDemoDto);
    assert.ok(await parse(save) instanceof WhatsAppDemoDto);
    for (const input of [
      {}, { action: 'connect' }, { version: 0 }, { ...connect, action: 'send' },
      ...[-1, 0.5, '0', null, Number.MAX_SAFE_INTEGER].map(version => ({ ...connect, version })),
      { ...save, enabled: 'true' }, { ...save, enabled: null }, { ...save, text: [] },
      { ...save, eventId: 'other' }, { ...save, eventId: null },
      ...['phone', 'recipient', 'line', 'businessId', 'templateName', 'token', 'mode', 'history'].map(key => ({ ...connect, [key]: 'x' })),
    ]) {
      await assert.rejects(parse(input), BadRequestException);
    }
  });
});
