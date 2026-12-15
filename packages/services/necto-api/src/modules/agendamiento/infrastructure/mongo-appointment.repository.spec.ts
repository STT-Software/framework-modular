import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createConnection, type Connection, type Model } from 'mongoose';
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
