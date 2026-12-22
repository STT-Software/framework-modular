import assert from 'node:assert/strict';
import { it } from 'node:test';
import { validateSync } from 'class-validator';
import { InvalidPedidosDataError } from '../../domain/errors';
import { normalizePickup, normalizeSchedule } from '../../domain/pickup';
import { pickupInput, scheduleInput } from '../../fakes.spec';
import { CreatePickupDto, SavePickupScheduleDto, SetPickupActiveDto, UpdatePickupStatusDto } from './pedidos-pickups.dto';

function invalidFields(dto: object) {
  return validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).map(error => error.property).sort();
}

it('accepts valid pickups and rejects unknown fields, invalid dates and empty or malformed values', () => {
  assert.deepEqual(invalidFields(Object.assign(new CreatePickupDto(), pickupInput)), []);
  assert.deepEqual(invalidFields(Object.assign(new SavePickupScheduleDto(), scheduleInput)), []);
  assert.deepEqual(invalidFields(Object.assign(new CreatePickupDto(), pickupInput, {
    businessId: 'foreign', kind: 'recurring', date: '2026-02-29', timeSlot: ' ', packages: 0,
  })), ['businessId', 'date', 'kind', 'packages', 'timeSlot']);
  assert.deepEqual(invalidFields(Object.assign(new SavePickupScheduleDto(), scheduleInput, {
    days: ['foo'], enabled: true, address: ' ', slot: 'night',
  })), ['address', 'days', 'enabled', 'slot']);
  assert.deepEqual(invalidFields(Object.assign(new SetPickupActiveDto(), { enabled: 'false', id: 'x' })), ['enabled', 'id']);
});

it('accepts pickup statuses and rejects unknown fields, invalid statuses and invalid notes', () => {
  const fields = (body: object) => invalidFields(Object.assign(new UpdatePickupStatusDto(), body));
  for (const status of ['assigned', 'incident', 'scheduled', 'completed']) {
    assert.deepEqual(fields({ status }), []);
  }
  assert.deepEqual(fields({ status: 'incident', note: 'x'.repeat(300) }), []);
  assert.deepEqual(fields({ status: 'cancelled', updatedBy: 'fake', note: 123 }), ['note', 'status', 'updatedBy']);
  assert.deepEqual(fields({ note: 'x'.repeat(301) }), ['note', 'status']);
});

it('normalizes text, preserves the local time window and orders unique weekdays', () => {
  assert.equal(normalizePickup({ ...pickupInput, timeSlot: ' 14:00 - 16:00 ' }).timeSlot, '14:00 - 16:00');
  assert.deepEqual(normalizeSchedule({ ...scheduleInput, days: ['friday', 'monday', 'friday'] }).days, ['monday', 'friday']);
  for (const patch of [{ date: '2026-04-31' }, { date: '2026-01-01T00:00' }, { dispatcher: ' ' }, { packages: Infinity }]) {
    assert.throws(() => normalizePickup({ ...pickupInput, ...patch }), InvalidPedidosDataError);
  }
  for (const patch of [{ days: [] }, { carrier: '' }, { dispatcherLastName: ' ' }, { warehouse: '' }, { packages: -1 }]) {
    assert.throws(() => normalizeSchedule({ ...scheduleInput, ...patch }), InvalidPedidosDataError);
  }
});
