import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createConnection, type Connection, type Model } from 'mongoose';
import type { BusinessDirectory } from '../../businesses/public';
import { AgendamientoWrites } from '../application/agendamiento-writes';
import { PublicBookingService } from '../application/public-booking.service';
import { initialConfiguration } from '../domain/configuration';
import type { AgendamientoRepository } from '../domain/configuration.repository';
import type { Appointment } from '../domain/appointment';
import { AppointmentRecord, AppointmentSchema, MongoAppointmentRepository } from './mongo-appointment.repository';

const uri = process.env.NECTO_TEST_MONGODB_URI;

describe('MongoAppointmentRepository (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  const businessId = `test-${randomUUID()}`;
  let connection: Connection;
  let model: Model<AppointmentRecord>;
  let repository: MongoAppointmentRepository;

  before(async () => {
    connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
    model = connection.model<AppointmentRecord>(AppointmentRecord.name, AppointmentSchema);
    await model.init();
    repository = new MongoAppointmentRepository(model);
  });

  after(async () => {
    try {
      if (connection?.readyState === 1) await model.deleteMany({ businessId });
    } finally {
      await connection?.close();
    }
  });

  it('reserves once across two public API instances and frees the slot on cancellation', async () => {
    const professionalId = randomUUID();
    const date = '2026-12-07';
    const config = initialConfiguration('other');
    config.readyAt = new Date();
    config.professionals = [{ id: professionalId, name: 'Ana', specialty: 'Consulta', slotMinutes: 30,
      availability: [{ day: 'mon', ranges: [{ start: '08:00', end: '09:00' }] }] }];
    const configurations: AgendamientoRepository = {
      async find() { return config; }, async save() {}, async businessIdsForOperator() { return []; },
    };
    const businesses: BusinessDirectory = {
      async find() {
        return { id: businessId, ownerId: 'owner', name: 'Test', status: 'active', category: 'other', categoryOther: null,
          timezone: 'America/Bogota', modules: ['agendamiento'], boss: { assignmentId: 'boss', name: 'Ana', email: 'admin@example.test' } };
      },
      async findOwned() { return null; }, async findActiveByBossEmail() { return []; },
    };
    const clock = { now: () => new Date('2026-12-07T12:00:00Z') };
    const instance = () => new PublicBookingService(configurations, repository, businesses, clock, new AgendamientoWrites());
    const input = { professionalId, date, time: '08:00', service: 'Consulta', clientName: 'Andrea', clientPhone: '+573000000000' };
    const results = await Promise.allSettled([instance().create(businessId, input), instance().create(businessId, input)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected')?.reason.code, 'appointment-overlap');
    const records = await repository.list(businessId, date, date, [professionalId]);
    assert.equal(records.length, 1);
    assert.equal(records[0].status, 'pending');
    assert.equal(records[0].createdBy, 'public-booking');
    assert.deepEqual(await instance().slots(businessId, professionalId, date), ['08:30']);
    await repository.replace({ ...records[0], status: 'cancelled', revision: 2 }, 1);
    assert.deepEqual(await instance().slots(businessId, professionalId, date), ['08:00', '08:30']);

    const key = randomUUID();
    const [first, retry] = await Promise.all([
      instance().create(businessId, input, key), instance().create(businessId, input, key),
    ]);
    assert.deepEqual(retry, first);
    assert.equal(await model.countDocuments({ businessId, professionalId, 'details.status': 'pending' }), 1);
    assert.equal(await repository.findPublicBooking('other', key), null);
    await assert.rejects(instance().create(businessId, { ...input, time: '08:30' }, key),
      { code: 'idempotency-key-mismatch' });
    const stored = await repository.find(businessId, first.id);
    assert.ok(stored);
    assert.ok(!('publicBooking' in stored));
    await repository.replace({ ...stored, time: '08:30', status: 'confirmed', revision: 2 }, 1);
    assert.deepEqual(await instance().create(businessId, input, key), first);
    assert.equal((await repository.find(businessId, first.id))?.time, '08:30');
    assert.equal(await model.countDocuments({ businessId, professionalId }), 2);
    for (const field of ['clientName', 'clientPhone', 'notes', 'fingerprint', 'key']) {
      assert.ok(!(field in retry));
    }
    const raceKey = randomUUID();
    const otherProfessional = randomUUID();
    const requests = ['08:00', '08:30'].map(time => {
      const id = randomUUID();
      return repository.insert({ ...stored, id, professionalId: otherProfessional, time }, {
        key: raceKey, fingerprint: time, receipt: { ...first, id, time },
      });
    });
    const race = await Promise.allSettled(requests);
    assert.equal(race.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(await model.countDocuments({ businessId, professionalId: otherProfessional }), 1);
  });

  it('allows one overlapping booking, then releases its minutes when marked as a no-show', async () => {
    const first: Appointment = {
      id: randomUUID(), businessId, professionalId: randomUUID(), clientName: 'Andrea', clientPhone: '+573000000000',
      service: 'Consulting', createdBy: 'operator@example.test', date: '2026-12-07', time: '08:00',
      durationMinutes: 60, modality: 'in_person', status: 'pending', revision: 1,
    };
    const second: Appointment = { ...first, id: randomUUID(), time: '08:30' };
    const outcomes = await Promise.allSettled([repository.insert(first), repository.insert(second)]);
    const accepted = outcomes.find(result => result.status === 'fulfilled')?.value;
    const rejected = outcomes.find(result => result.status === 'rejected')?.reason;
    assert.ok(accepted);
    assert.equal(rejected?.code, 'appointment-overlap');
    assert.deepEqual(await repository.listOpenFrom(businessId, first.date, [first.professionalId]), [accepted]);

    const missed: Appointment = { ...accepted, status: 'no_show', revision: 2 };
    await repository.replace(missed, 1);
    const newBooking = accepted.id === first.id ? second : first;
    await repository.insert(newBooking);
    assert.deepEqual(await repository.listOpenFrom(businessId, first.date, [first.professionalId]), [newBooking]);
    assert.equal((await repository.find(businessId, accepted.id))?.status, 'no_show');

    await assert.rejects(repository.replace({ ...missed, status: 'cancelled' }, 1), { code: 'stale-appointment' });
  });
});
