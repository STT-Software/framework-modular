import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import type { AdminRequest } from '../../business-access/public';
import { AssignPendingMessageDto, PendingMessageParams, WhatsAppPendingController } from './whatsapp-pending.controller';

const pipe = new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory,
});
const body = (value: unknown) => pipe.transform(value, { type: 'body', metatype: AssignPendingMessageDto });
const params = (id: unknown) => pipe.transform({ businessId: 'shop', id }, { type: 'param', metatype: PendingMessageParams });

describe('WhatsApp pending message endpoints', () => {
  it('restricts all non-cacheable routes to the current business administrator', () => {
    const controller = WhatsAppPendingController;
    assert.equal(Reflect.getMetadata('path', controller), 'business-setup/businesses/:businessId/integrations/whatsapp/pending');
    const guards: Function[] = Reflect.getMetadata('__guards__', controller);
    assert.deepEqual(guards.map(guard => guard.name), ['AuthenticationGuard', 'BusinessAdminGuard', 'BusinessAdministeredGuard']);
    assert.deepEqual(Reflect.getMetadata('__interceptors__', controller), [NoStoreInterceptor]);
    assert.equal(Reflect.getMetadata('method', controller.prototype.list), RequestMethod.GET);
    assert.equal(Reflect.getMetadata('method', controller.prototype.assign), RequestMethod.POST);
    assert.equal(Reflect.getMetadata('path', controller.prototype.assign), ':id/assign');
    assert.equal(Reflect.getMetadata('__httpCode__', controller.prototype.assign), 200);
    assert.equal(Reflect.getMetadata('method', controller.prototype.close), RequestMethod.POST);
    assert.equal(Reflect.getMetadata('path', controller.prototype.close), ':id/close');
  });

  it('accepts only a canonical inbox id, never a message id or a query object', async () => {
    const id = '0123456789abcdef'.repeat(4);
    assert.equal((await params(id)).id, id);
    for (const invalid of [id.toUpperCase(), id.slice(1), id + 'f', 'wamid.1', null, [id], { $gt: '' }]) {
      await assert.rejects(params(invalid), BadRequestException);
    }
  });

  it('takes the identity from the verified session for all operations', async () => {
    const request = { adminSession: { email: 'admin@example.test' } } as AdminRequest;
    const calls: unknown[][] = [];
    const controller = new WhatsAppPendingController({
      async list(...args) {
        calls.push(args);
        return { connected: false, modules: [], items: [], total: 0 };
      },
      async assign(...args) { calls.push(args); return { assigned: true }; },
      async close(...args) { calls.push(args); return { closed: true }; },
    });
    const id = '4'.repeat(64);
    await controller.list(request, 'shop');
    await controller.assign(request, { businessId: 'shop', id }, { module: 'turnos' });
    await controller.close(request, { businessId: 'shop', id });
    assert.deepEqual(calls, [['admin@example.test', 'shop'], ['admin@example.test', 'shop', id, 'turnos'], ['admin@example.test', 'shop', id]]);
  });

  it('accepts only the destination and rejects caller-provided identity, routing and message fields', async () => {
    for (const module of ['turnos', 'pedidos']) assert.equal((await body({ module })).module, module);
    for (const invalid of [
      {}, { module: null }, { module: ['pedidos'] }, { module: 'pending' }, { module: 'agendamiento' },
      ...['businessId', 'actorId', 'email', 'token', 'phoneNumberId', 'wabaId', 'ticketId', 'orderId', 'text', 'id']
        .map(field => ({ module: 'turnos', [field]: 'injected' })),
    ]) await assert.rejects(body(invalid), BadRequestException);
  });
});
