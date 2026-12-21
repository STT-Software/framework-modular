import 'reflect-metadata';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { StorefrontOrderDto } from './dto/storefront.dto';

const pipe = new ValidationPipe({
  transform: true, whitelist: true, forbidNonWhitelisted: true, exceptionFactory: validationExceptionFactory,
});
const parse = (changes: object) => pipe.transform({
  customerName: ' Ana Ruiz ', customerPhone: ' +57 (310) 123-4567 ', address: ' Calle 15 ',
  modality: 'delivery', items: [{ productId: 'coffee', quantity: 1 }], promotion: false,
  catalogVersion: 1, policyVersion: 2, ...changes,
}, { type: 'body', metatype: StorefrontOrderDto });

it('returns 400 with field errors for missing, malformed or incomplete storefront customer data', async () => {
  for (const [field, values] of Object.entries({
    customerName: [undefined, null, 42, '  ', ' A ', 'a'.repeat(121)],
    customerPhone: [undefined, 3123456789, ' ', '310.123.4567', 'abc3101234567', '+57-1234', '1'.repeat(16)],
    address: [undefined, null, {}, '', '   ', '1 2 3 4', 'a'.repeat(201)],
  })) {
    for (const value of values) {
      await assert.rejects(parse({ [field]: value }), error => {
        assert.ok(error instanceof BadRequestException);
        assert.equal(error.getStatus(), 400);
        const body = error.getResponse() as { fields: Record<string, string[]> };
        assert.deepEqual(Object.keys(body.fields), [field]);
        return true;
      });
    }
  }
});

it('trims contact and delivery fields and omits pickup addresses', async () => {
  const order = await parse({});
  assert.equal(order.customerName, 'Ana Ruiz');
  assert.equal(order.customerPhone, '+57 (310) 123-4567');
  assert.equal(order.address, 'Calle 15');
  for (const address of [undefined, '', '  ', 'Calle 15']) {
    assert.equal((await parse({ modality: 'pickup', address })).address, undefined);
  }
});
