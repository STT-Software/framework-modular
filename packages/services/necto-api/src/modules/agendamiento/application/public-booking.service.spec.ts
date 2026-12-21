import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import type { BusinessAccessView, BusinessDirectory } from '../../businesses/public';
import type { Appointment } from '../domain/appointment';
import type { AppointmentRepository, PublicBookingRecord } from '../domain/appointment.repository';
import { initialConfiguration, type Configuration } from '../domain/configuration';
import type { AgendamientoRepository } from '../domain/configuration.repository';
import { AgendamientoWrites } from './agendamiento-writes';
import { PublicBookingService } from './public-booking.service';

const businessId = 'business';
const professionalId = randomUUID();
const date = '2026-12-07';
const input = { professionalId, date, time: '19:30', clientName: 'Ana', clientPhone: '+573001234567', service: 'Consulta', notes: 'Confidencial' };

function setup(rows: Appointment[] = []) {
  const business: BusinessAccessView = {
    id: businessId, ownerId: 'owner', name: 'Studio', status: 'active', category: 'other', categoryOther: null,
    timezone: 'America/Bogota', modules: ['agendamiento'], boss: { assignmentId: 'boss', name: 'Rosa', email: 'boss@example.test' },
  };
  const config: Configuration = {
    ...initialConfiguration('other'), readyAt: new Date(),
    professionals: [{ id: professionalId, name: 'María', specialty: 'Diseño', slotMinutes: 30,
      availability: [{ day: 'mon', ranges: [{ start: '18:00', end: '22:00' }] }] }],
    operators: [{ id: 'op', email: 'team@example.test', name: 'Teo', professionalIds: [professionalId], permissions: ['create'], active: true }],
  };
  config.rules.durationMinutes = 60;
  const businesses: BusinessDirectory = {
    async find(id) { return id === business.id ? business : null; },
    async findOwned() { return null; }, async findActiveByBossEmail() { return []; },
  };
  const configurations: AgendamientoRepository = {
    async find() { return config; }, async save() {}, async businessIdsForOperator() { return []; },
  };
  const bookings = new Map<string, PublicBookingRecord>();
  const appointments: AppointmentRepository = {
    async findPublicBooking(id, key) { return bookings.get(id + ':' + key) ?? null; },
    async list(id, from, to, ids) { return rows.filter(row => row.businessId === id && row.date >= from && row.date <= to && ids?.includes(row.professionalId)); },
    async insert(row, booking) {
      if (booking) bookings.set(row.businessId + ':' + booking.key, booking);
      rows.push(row);
      return row;
    },
    async find() { return null; }, async listOpenFrom() { return []; }, async replace(row) { return row; },
  };
  // Tuesday in UTC is still Monday 19:10 in Bogotá.
  const clock = { now: () => new Date('2026-12-08T00:10:00Z') };
  const service = new PublicBookingService(configurations, appointments, businesses, clock, new AgendamientoWrites());
  return { service, business, config, rows };
}

it('hides missing, paused, disabled and unpublished businesses on all public endpoints', async () => {
  const { service, business, config } = setup();
  const unavailable = async (id = businessId) => {
    const failure = { kind: 'not-found', code: 'booking-unavailable' };
    await assert.rejects(service.open(id), failure);
    await assert.rejects(service.slots(id, professionalId, date), failure);
    await assert.rejects(service.create(id, input), failure);
  };
  await unavailable('missing');
  business.status = 'paused';
  await unavailable();
  business.status = 'active';
  business.modules = [];
  await unavailable();
  business.modules = ['agendamiento'];
  config.readyAt = null;
  await unavailable();
  config.readyAt = new Date();
  config.professionals = [];
  await unavailable();
});

it('projects only public data and uses local time, slot size, full duration and released minutes', async () => {
  const row: Appointment = { ...input, businessId, id: 'a', time: '20:00', createdBy: 'admin@example.test', revision: 1,
    durationMinutes: 60, status: 'pending', modality: 'virtual' };
  const { service } = setup([row, { ...row, professionalId: 'different', time: '21:00' }]);
  assert.deepEqual(await service.open(businessId), {
    businessName: 'Studio', timezone: 'America/Bogota', rules: { durationMinutes: 60, modality: 'in_person' },
    professionals: [{ id: professionalId, name: 'María', specialty: 'Diseño', days: ['mon'], slotMinutes: 30 }],
  });
  for (const status of ['pending', 'confirmed', 'completed'] as const) {
    row.status = status;
    assert.deepEqual(await service.slots(businessId, professionalId, date), ['21:00']);
  }
  for (const status of ['no_show', 'cancelled'] as const) {
    row.status = status;
    assert.deepEqual(await service.slots(businessId, professionalId, date), ['19:30', '20:00', '20:30', '21:00']);
  }
  assert.deepEqual(await service.slots(businessId, professionalId, '2026-12-08'), []);
});

it('validates published rules, issues a private-data-free receipt and serializes overlapping requests', async () => {
  const { service, config, rows } = setup();
  for (const time of ['18:30', '19:15', '21:30']) {
    await assert.rejects(service.create(businessId, { ...input, time }), { code: 'agenda-invalid-slot' });
  }
  await assert.rejects(service.create(businessId, { ...input, modality: 'virtual' }), { code: 'agenda-invalid-modality' });
  const results = await Promise.allSettled([service.create(businessId, input), service.create(businessId, { ...input, time: '20:00' })]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].status, 'rejected');
  assert.equal(results[1].reason.code, 'appointment-overlap');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].createdBy, 'public-booking');
  assert.deepEqual(results[0].value, {
    id: rows[0].id, professionalName: 'María', service: 'Consulta', date, time: input.time,
    durationMinutes: 60, modality: 'in_person', status: 'pending', timezone: 'America/Bogota',
  });
  config.rules.modality = 'both';
  await assert.rejects(service.create(businessId, { ...input, time: '20:30' }), { code: 'agenda-invalid-modality' });
  assert.equal((await service.create(businessId, { ...input, time: '20:30', modality: 'virtual' })).modality, 'virtual');
});

it('replays only the original public receipt before checking current rules or availability', async () => {
  const { service, rows, config, business } = setup();
  const key = randomUUID();
  const receipt = await service.create(businessId, input, key);
  assert.deepEqual(await service.create(businessId, { ...input }, key), receipt);
  assert.deepEqual(receipt, {
    id: rows[0].id, professionalName: 'María', date, time: input.time, service: input.service,
    durationMinutes: 60, modality: 'in_person', timezone: 'America/Bogota', status: 'pending',
  });
  for (const otherKey of [undefined, randomUUID()]) {
    await assert.rejects(service.create(businessId, { ...input, clientName: 'Other' }, otherKey),
      { kind: 'conflict', code: 'appointment-overlap' });
  }
  rows[0].status = 'cancelled';
  config.professionals[0].name = 'New name';
  config.rules.modality = 'virtual';
  assert.deepEqual(await service.create(businessId, input, key), receipt);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'cancelled');
  business.status = 'paused';
  await assert.rejects(service.create(businessId, input, key), { code: 'booking-unavailable' });
});

it('rejects malformed keys and changes to any field of an existing public request', async () => {
  const { service, rows } = setup();
  for (const invalid of ['', '1234567', 'a'.repeat(65), 'invalid key', 'two, keys']) {
    await assert.rejects(service.create(businessId, input, invalid), { kind: 'invalid', code: 'invalid-idempotency-key' });
  }
  const key = 'a_B-1234';
  await service.create(businessId, input, key);
  for (const changes of [
    { professionalId: randomUUID() }, { date: '2026-12-14' }, { time: '20:30' }, { clientName: 'New' },
    { clientPhone: '3001234568' }, { service: 'Other' }, { modality: 'virtual' as const }, { notes: undefined },
  ]) {
    await assert.rejects(service.create(businessId, { ...input, ...changes }, key),
      { kind: 'conflict', code: 'idempotency-key-mismatch' });
  }
  assert.equal(rows.length, 1);
});
