import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { PublicBookingService } from '../application/public-booking.service';
import { PublicBookingController } from './public-booking.controller';
import { PublicAppointmentDto, PublicSlotsDto } from './public-booking.dto';

const query = { professionalId: randomUUID(), date: '2026-12-21' };
const appointment = { ...query, time: '09:30', clientName: ' Ana ', clientPhone: '+57 (300) 123-4567', service: 'Consulta' };
const check = (dto: object) => validate(dto, { whitelist: true, forbidNonWhitelisted: true });

it('validates public slot queries and rejects overrides of server-owned fields', async () => {
  assert.deepEqual(await check(plainToInstance(PublicSlotsDto, query)), []);
  const dto = plainToInstance(PublicAppointmentDto, appointment);
  assert.deepEqual(await check(dto), []);
  assert.equal(dto.clientName, 'Ana');
  assert.equal(dto.clientPhone, '+573001234567');
  for (const data of [{ durationMinutes: 30 }, { status: 'confirmed' }, { createdBy: 'operator' }, { notes: 'x'.repeat(501) },
    { date: '2026-02-30' }, { time: '24:00' }, { time: '11:61' }, { modality: 'both' }, { clientName: '  ' },
    { clientPhone: '' }, { clientPhone: 'abc12345' }, { service: '   ' }, { professionalId: 'invalid' }]) {
    assert.ok((await check(plainToInstance(PublicAppointmentDto, { ...appointment, ...data }))).length, JSON.stringify(data));
  }
  assert.ok((await check(plainToInstance(PublicSlotsDto, { ...query, appointmentId: randomUUID() }))).length);
});

it('forwards the optional idempotency key separately from the public appointment body', async () => {
  const calls: unknown[][] = [];
  const controller = new PublicBookingController({
    async create(...args: unknown[]) { calls.push(args); },
  } as unknown as PublicBookingService);
  const dto = plainToInstance(PublicAppointmentDto, appointment);
  await controller.create('business', dto, 'booking-key');
  await controller.create('business', dto);
  assert.deepEqual(calls, [['business', dto, 'booking-key'], ['business', dto, undefined]]);
});
