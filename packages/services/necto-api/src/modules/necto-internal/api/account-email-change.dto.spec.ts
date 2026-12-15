import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ConfirmAccountEmailDto, RequestAccountEmailDto } from './account-email-change.dto';

const operationId = randomUUID();
const strict = (dto: object) => validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });

it('validates only the request fields and normalizes email and reason', () => {
  const body = { operationId, newEmail: '  New@Necto.test ', reason: '  Requested  ' };
  const dto = plainToInstance(RequestAccountEmailDto, body);
  assert.deepEqual(strict(dto), []);
  assert.equal(dto.newEmail, 'new@necto.test');
  assert.equal(dto.reason, 'Requested');
  for (const invalid of [{ reason: '  ' }, { reason: 'x'.repeat(401) }, { clientId: 'other' }, { newEmail: 'invalid' }, { operationId: '1' }]) {
    assert.ok(strict(plainToInstance(RequestAccountEmailDto, { ...body, ...invalid })).length);
  }
});

it('requires six digits as text and an operation ID, rejecting extra confirmation fields', () => {
  const body = { operationId, code: '001 203' };
  const dto = plainToInstance(ConfirmAccountEmailDto, body);
  assert.deepEqual(strict(dto), []);
  assert.equal(dto.code, '001203');
  for (const invalid of [{ code: 123456 }, { code: '00000' }, { code: '12345x' }, { code: '1234567' }, { operationId: null }, { newEmail: 'other@necto.test' }]) {
    assert.ok(strict(plainToInstance(ConfirmAccountEmailDto, { ...body, ...invalid })).length);
  }
});
