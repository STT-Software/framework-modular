import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { BusinessAccessChecks } from '../../business-access/public';
import type { BusinessAccessView, BusinessDirectory } from '../../businesses/public';
import type { Appointment } from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';
import { ConfigurationConflict, initialConfiguration, type Configuration, type Professional } from '../domain/configuration';
import type { AgendamientoRepository } from '../domain/configuration.repository';
import { AgendamientoWrites } from './agendamiento-writes';
import { AgendamientoOperationService } from './operation.service';

const admin = { businessId: 'business', email: 'admin@example.test', role: 'admin' } as const;
const operator = { businessId: admin.businessId, email: 'operator@example.test', role: 'operator' } as const;
const date = '2026-12-07';
const professional: Professional = {
  id: 'professional', name: 'Andrea', specialty: 'Consulting', slotMinutes: 30,
  availability: [{ day: 'mon', ranges: [{ start: '08:00', end: '11:00' }] }],
};
const other = { ...professional, id: 'unassigned' };
const booking: Appointment = {
  id: 'appointment', businessId: admin.businessId, professionalId: professional.id,
  createdBy: operator.email, clientName: 'Tania', clientPhone: '+573000000000', service: 'Consulting',
  date, time: '08:00', durationMinutes: 30, modality: 'in_person', status: 'pending', revision: 2,
};

function fixture(rows: Appointment[], permissions: Configuration['operators'][number]['permissions'] = ['create'], at = '2026-12-07T13:20:00Z') {
  const readyAt = new Date('2026-12-01T12:00:00Z');
  let config: Configuration = {
    ...initialConfiguration('other'), revision: 4, readyAt,
    professionals: [professional, other],
    operators: [{ id: 'operator', email: operator.email, name: 'Jorge', professionalIds: [professional.id], permissions, active: true }],
  };
  const business: BusinessAccessView = {
    id: admin.businessId, ownerId: 'owner', name: 'Business', status: 'active', category: 'other', categoryOther: null,
    timezone: 'America/Bogota', modules: ['agendamiento'], boss: { assignmentId: 'admin', name: 'María', email: admin.email },
  };
  const configurations: AgendamientoRepository = {
    async find() { return config; }, async businessIdsForOperator() { return [business.id]; },
    async save(id, revision, update) {
      assert.equal(id, business.id);
      assert.equal(revision, config.revision);
      config = update;
    },
  };
  const appointments: AppointmentRepository = {
    async list(id, from, to, ids) { return rows.filter(row => row.businessId === id && row.date >= from && row.date <= to && (!ids || ids.includes(row.professionalId))); },
    async listOpenFrom(id, from, ids) {
      return rows.filter(row => row.businessId === id && row.date >= from && ids.includes(row.professionalId) && (row.status === 'pending' || row.status === 'confirmed'));
    },
    async find(businessId, id) { return rows.find(row => row.businessId === businessId && row.id === id) ?? null; },
    async findPublicBooking() { return null; },
    async insert(row) { rows.push(row); return row; },
    async replace(row, revision) {
      const index = rows.findIndex(item => item.id === row.id && item.revision === revision);
      assert.ok(index !== -1, 'the write uses the revision presented by the caller');
      rows[index] = row;
      return row;
    },
  };
  const businesses: BusinessDirectory = {
    async find(id) { return id === business.id ? business : null; },
    async findOwned() { return null; }, async findActiveByBossEmail() { return []; },
  };
  const access: BusinessAccessChecks = {
    async requireSession() {},
    async requireAdministrator(email) { assert.equal(email, admin.email); },
    async requireOperator(email) { assert.equal(email, operator.email); },
  };
  const clock = { now: () => new Date(at) };
  return { service: new AgendamientoOperationService(configurations, appointments, businesses, access, clock, new AgendamientoWrites()), configuration: () => config };
}

it('opens the new appointment for a create-only operator but hides appointments they did not create', async () => {
  const invisible = { ...booking, id: 'by-admin', createdBy: admin.email };
  const unassigned = { ...booking, id: 'unassigned', professionalId: other.id };
  const { service } = fixture([invisible, unassigned]);
  const { id, businessId, createdBy, status, revision, ...input } = booking;
  await service.create(operator, id, { ...input, time: '08:30' });
  assert.equal((await service.detail(operator, id)).appointment.clientName, input.clientName);
  await assert.rejects(service.detail(operator, invisible.id), { code: 'appointment-not-found' });
  await assert.rejects(service.detail(operator, unassigned.id), { code: 'appointment-not-found' });
  assert.equal((await service.detail(admin, unassigned.id)).appointment.id, unassigned.id);
});

it('releases a no-show while keeping completed appointments reserved', async () => {
  const completed = { ...booking, id: 'completed', status: 'completed', time: '09:00' } as const;
  const open = { ...booking, id: 'open', time: '09:30' } as const;
  const { service } = fixture([booking, completed, open]);
  const missed = await service.changeStatus(admin, booking.id, booking.revision, 'no_show');
  assert.equal(missed.status, 'no_show');
  const slots = await service.slots(admin, professional.id, date, 30);
  assert.equal(slots.find(slot => slot.time === '09:00')?.available, false);
  assert.equal(slots.find(slot => slot.time === '09:30')?.available, false);
  const reusable = fixture([{ ...missed, businessId: admin.businessId, createdBy: admin.email, time: '09:00' }]);
  assert.equal((await reusable.service.slots(admin, professional.id, date, 30)).find(slot => slot.time === '09:00')?.available, true);
  await assert.rejects(service.slots(admin, professional.id, date, 30, completed.id), { code: 'appointment-not-found' });
  assert.equal((await service.slots(admin, professional.id, date, 30, open.id)).find(slot => slot.time === '09:30')?.available, true);
});

it('rejects both old and future revisions before applying an appointment transition', async () => {
  const { service } = fixture([booking]);
  await assert.rejects(service.changeStatus(admin, booking.id, 1, 'confirmed'), { code: 'stale-appointment' });
  await assert.rejects(service.reschedule(admin, booking.id, 3, { date, time: '08:30', durationMinutes: 30 }), { code: 'stale-appointment' });
  assert.equal((await service.detail(admin, booking.id)).appointment.revision, booking.revision);
});

it('updates the assigned professional’s hours without overwriting other settings or making the module pending', async () => {
  const { service, configuration } = fixture([], ['availability']);
  const { revision, professionals } = await service.availability(operator);
  assert.deepEqual(professionals.map(row => row.id), [professional.id]);
  const schedule = { slotMinutes: 45, availability: professional.availability } as const;
  await assert.rejects(service.updateAvailability(operator, other.id, revision, schedule), { code: 'agenda-professional-not-found' });
  const original = configuration();
  const saved = await service.updateAvailability(operator, professional.id, revision, schedule);
  assert.deepEqual(saved, { revision: 5, professional: { ...professional, ...schedule } });
  assert.deepEqual(configuration(), { ...original, revision: 5, professionals: [saved.professional, other] });
  await assert.rejects(service.updateAvailability(operator, professional.id, revision, schedule), ConfigurationConflict);
  await assert.rejects(fixture([]).service.updateAvailability(operator, professional.id, revision, schedule), { code: 'agenda-access-denied' });
});

it('protects ongoing and future appointments when changing hours and ignores elapsed and released bookings', async () => {
  const availability = [{ day: 'mon' as const, ranges: [{ start: '09:00', end: '12:00' }] }];
  const input = { slotMinutes: 30 as const, availability };
  const ongoing = fixture([booking], ['availability']);
  await assert.rejects(ongoing.service.updateAvailability(operator, professional.id, 4, input), { code: 'agenda-open-appointments' });
  const future = fixture([{ ...booking, date: '2026-12-14', status: 'confirmed' }], ['availability']);
  await assert.rejects(future.service.updateAvailability(operator, professional.id, 4, input), { code: 'agenda-open-appointments' });
  const closed = fixture([{ ...booking, durationMinutes: 30, time: '07:30' }, { ...booking, id: 'no-show', status: 'no_show' }], ['availability']);
  assert.equal((await closed.service.updateAvailability(operator, professional.id, 4, input)).revision, 5);
});

it('keeps the appointment and weekly schedule compatible when both writes arrive together', async () => {
  const { id, businessId, createdBy, status, revision, ...input } = booking;
  const candidate = { ...input, time: '08:30' };
  const availability = [{ day: 'mon' as const, ranges: [{ start: '09:00', end: '12:00' }] }];
  const schedule = { slotMinutes: 30 as const, availability };

  const bookingFirst = fixture([], ['create', 'availability']);
  const [created, rejectedSchedule] = await Promise.allSettled([
    bookingFirst.service.create(operator, id, candidate),
    bookingFirst.service.updateAvailability(operator, professional.id, 4, schedule),
  ]);
  assert.equal(created.status, 'fulfilled');
  assert.equal(rejectedSchedule.status === 'rejected' && rejectedSchedule.reason.code, 'agenda-open-appointments');

  const scheduleFirst = fixture([], ['create', 'availability']);
  const [hours, rejectedAppointment] = await Promise.allSettled([
    scheduleFirst.service.updateAvailability(operator, professional.id, 4, schedule),
    scheduleFirst.service.create(operator, id, candidate),
  ]);
  assert.equal(hours.status, 'fulfilled');
  assert.equal(rejectedAppointment.status === 'rejected' && rejectedAppointment.reason.code, 'agenda-invalid-slot');
});

it('counts returning clients from completed appointments and excludes released minutes from occupancy', async () => {
  const completed = { ...booking, status: 'completed' } as const;
  const repeated = { ...completed, id: 'repeated', clientPhone: '573000000000', time: '08:30' };
  const service = fixture([
    completed, repeated,
    { ...booking, id: 'missed', time: '09:00', status: 'no_show', clientPhone: '+573000000001' },
    { ...booking, id: 'upcoming', time: '09:30', clientPhone: '+573000000002' },
  ]).service;
  const report = await service.insights(admin, { from: date, to: date });
  assert.equal(report.total, 4);
  assert.equal(report.clients, 1);
  assert.equal(report.returning, 1);
  assert.equal(report.occupancy[0].bookedMinutes, 90);
});

it('exposes only upcoming contact slots in the permitted agenda and applies a half-open local week', async () => {
  const rows: Appointment[] = [
    booking,
    { ...booking, id: 'now', time: '08:20' },
    { ...booking, id: 'last', date: '2026-12-14', time: '08:19', status: 'confirmed' },
    { ...booking, id: 'end', date: '2026-12-14', time: '08:20' },
    { ...booking, id: 'private', time: '09:00', professionalId: other.id },
    { ...booking, id: 'elsewhere', time: '09:00', businessId: 'another' },
    { ...booking, id: 'unrelated', time: '09:00', clientPhone: '3111111111' },
    { ...booking, id: 'past', time: '08:19' },
    { ...booking, id: 'completed', time: '09:00', status: 'completed' },
  ];
  const phones = new Set(['573000000000']);
  const { service } = fixture(rows, ['calendar']);
  const visits = await service.upcomingForContacts(operator, phones);
  assert.deepEqual(visits?.map(row => [row.id, row.withinWeek]), [['now', true], ['last', true], ['end', false]]);
  assert.deepEqual(Object.keys(visits![0]).sort(), ['date', 'id', 'phone', 'professional', 'status', 'time', 'withinWeek']);
  assert.equal((await service.upcomingForContacts(admin, phones))?.length, 4);
  const later = fixture(rows, ['agenda'], '2026-12-07T13:20:01Z');
  const next = await later.service.upcomingForContacts(operator, phones);
  assert.deepEqual(next?.map(row => [row.id, row.withinWeek]), [['last', true], ['end', true]]);
  rows[1].status = 'cancelled';
  assert.deepEqual((await service.upcomingForContacts(operator, phones))?.map(row => row.id), ['last', 'end']);
  assert.deepEqual(await service.upcomingForContacts(operator, new Set()), []);
});

it('distinguishes missing agenda access from an empty authorized query', async () => {
  const phones = new Set(['573000000000']);
  const { service, configuration } = fixture([], ['agenda']);
  assert.deepEqual(await service.upcomingForContacts(operator, phones), []);
  configuration().operators[0].active = false;
  assert.equal(await service.upcomingForContacts(operator, phones), null);
  assert.equal(await fixture([], ['home', 'create']).service.upcomingForContacts(operator, phones), null);
});
