import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { MenuPreviewDto, MenuSettingsDto, WhatsAppMenuController } from './whatsapp-menu.controller';

const pipe = new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory,
});
const settings = (value: unknown) => pipe.transform(value, { type: 'body', metatype: MenuSettingsDto });
const preview = (value: unknown) => pipe.transform(value, { type: 'body', metatype: MenuPreviewDto });

describe('WhatsApp welcome menu endpoints', () => {
  it('restricts configuration and preview to the active business administrator without caching', () => {
    const controller = WhatsAppMenuController;
    assert.equal(Reflect.getMetadata('path', controller), 'business-setup/businesses/:businessId/integrations/whatsapp/menu');
    const guards: Function[] = Reflect.getMetadata('__guards__', controller);
    assert.deepEqual(guards.map(guard => guard.name), ['AuthenticationGuard', 'BusinessAdminGuard', 'BusinessAdministeredGuard']);
    assert.deepEqual(Reflect.getMetadata('__interceptors__', controller), [NoStoreInterceptor]);
    assert.equal(Reflect.getMetadata('method', controller.prototype.settings), RequestMethod.GET);
    assert.equal(Reflect.getMetadata('method', controller.prototype.configure), RequestMethod.PUT);
    assert.equal(Reflect.getMetadata('method', controller.prototype.preview), RequestMethod.POST);
    assert.equal(Reflect.getMetadata('path', controller.prototype.preview), 'preview');
    assert.equal(Reflect.getMetadata('__httpCode__', controller.prototype.preview), 200);
  });

  it('only accepts an explicit boolean and never lets the browser configure the line, audience or options', async () => {
    for (const enabled of [false, true]) assert.equal((await settings({ enabled })).enabled, enabled);
    for (const invalid of [{}, { enabled: 1 }, { enabled: 'true' }, { enabled: null },
      ...['businessId', 'recipient', 'modules', 'buttons', 'greeting', 'phoneNumberId', 'actorId']
        .map(field => ({ enabled: true, [field]: 'injected' }))]) {
      await assert.rejects(settings(invalid), BadRequestException);
    }
  });

  it('limits each preview to one through twenty steps and rejects activation or prior state', async () => {
    const messages = [{ text: 'Hola' }, { choice: 'turnos' }];
    assert.deepEqual((await preview({ messages })).messages, messages);
    for (const invalid of [{}, { messages: [] }, { messages: 'Hola' }, { messages: Array(21).fill({ text: 'a' }) },
      { messages, enabled: true }, { messages, state: 'turnos' }]) await assert.rejects(preview(invalid), BadRequestException);
  });
});
