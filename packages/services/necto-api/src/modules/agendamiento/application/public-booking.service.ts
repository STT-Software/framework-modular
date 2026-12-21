import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { BusinessDirectory } from '../../businesses/public';
import { AgendaError, localTime, slotAvailability, type AppointmentDraft } from '../domain/appointment';
import { AppointmentRepository, type PublicBookingRecord } from '../domain/appointment.repository';
import { AGENDAMIENTO_MODULE_ID, type Configuration } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';
import { AgendamientoWrites } from './agendamiento-writes';

type PublicBooking = Omit<AppointmentDraft, 'durationMinutes' | 'modality'> & { modality?: AppointmentDraft['modality'] };

function bookingIdentity(key: string, input: PublicBooking) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) {
    throw new AgendaError('invalid', 'invalid-idempotency-key', 'Invalid Idempotency-Key');
  }
  const { professionalId, date, time, clientName, clientPhone, service, modality, notes } = input;
  const payload = JSON.stringify([professionalId, date, time, clientName, clientPhone, service, modality, notes ?? '']);
  return { key, fingerprint: createHash('sha256').update(payload).digest('hex') };
}

@Injectable()
export class PublicBookingService {
  constructor(
    private readonly configurations: AgendamientoRepository,
    private readonly appointments: AppointmentRepository,
    private readonly businesses: BusinessDirectory,
    private readonly clock: Clock,
    private readonly writes: AgendamientoWrites,
  ) {}

  private async published(businessId: string) {
    const [business, settings] = await Promise.all([this.businesses.find(businessId), this.configurations.find(businessId)]);
    if (!business || business.status !== 'active' || !business.modules.includes(AGENDAMIENTO_MODULE_ID) ||
        !settings?.readyAt || !settings.professionals.length) {
      throw new AgendaError('not-found', 'booking-unavailable', 'Public booking is unavailable');
    }
    return { businessName: business.name, timezone: business.timezone ?? 'America/Bogota', settings };
  }

  async open(businessId: string) {
    const { businessName, timezone, settings } = await this.published(businessId);
    const { durationMinutes, modality } = settings.rules;
    return {
      businessName, timezone, rules: { durationMinutes, modality },
      professionals: settings.professionals.map(({ id, name, specialty, slotMinutes, availability }) => ({
        id, name, specialty, slotMinutes, days: availability.filter(day => day.ranges.length).map(day => day.day),
      })),
    };
  }

  private async schedule(businessId: string, settings: Configuration, timezone: string, professionalId: string, date: string) {
    const professional = settings.professionals.find(person => person.id === professionalId);
    if (!professional) throw new AgendaError('invalid', 'agenda-professional-not-found', 'Select a listed professional');
    const rows = await this.appointments.list(businessId, date, date, [professionalId]);
    const now = localTime(this.clock.now(), timezone);
    const slots = slotAvailability(professional, date, settings.rules.durationMinutes, now, rows);
    return { professional, slots };
  }

  async slots(businessId: string, professionalId: string, date: string) {
    const { settings, timezone } = await this.published(businessId);
    const { slots } = await this.schedule(businessId, settings, timezone, professionalId, date);
    return slots.filter(slot => slot.available).map(slot => slot.time);
  }

  private async replay(businessId: string, identity: Pick<PublicBookingRecord, 'key' | 'fingerprint'>) {
    const original = await this.appointments.findPublicBooking(businessId, identity.key);
    if (!original) return null;
    if (original.fingerprint !== identity.fingerprint) {
      throw new AgendaError('conflict', 'idempotency-key-mismatch', 'This key was used for another booking request');
    }
    return original.receipt;
  }

  create(businessId: string, input: PublicBooking, key?: string) {
    return this.writes.run(businessId, async () => {
      const { settings, timezone } = await this.published(businessId);
      const identity = key === undefined ? undefined : bookingIdentity(key, input);
      if (identity) {
        const original = await this.replay(businessId, identity);
        if (original) return original;
      }
      const { professionalId, date, time, clientName, clientPhone, service, notes } = input;
      const { durationMinutes, modality: rule } = settings.rules;
      const modality = input.modality ?? rule;
      if (modality === 'both' || (rule !== 'both' && modality !== rule)) {
        throw new AgendaError('invalid', 'agenda-invalid-modality', 'Select a supported appointment modality');
      }
      const { professional, slots } = await this.schedule(businessId, settings, timezone, professionalId, date);
      const slot = slots.find(candidate => candidate.time === time);
      if (!slot || slot.past) throw new AgendaError('invalid', 'agenda-invalid-slot', 'Select a future block within the schedule');

      const id = randomUUID();
      const receipt: PublicBookingRecord['receipt'] = {
        id, professionalName: professional.name, service, date, time, durationMinutes, modality, status: 'pending', timezone,
      };
      try {
        if (!slot.available) throw new AgendaError('conflict', 'appointment-overlap', 'This block is no longer available');
        await this.appointments.insert({
          id, businessId, professionalId, clientName, clientPhone, service, date, time, durationMinutes,
          modality, ...(notes && { notes }), status: 'pending', createdBy: 'public-booking', revision: 1,
        }, identity && { ...identity, receipt });
      } catch (error) {
        // A different API instance may have committed the same request since our first lookup.
        if (identity && error instanceof AgendaError && error.code === 'appointment-overlap') {
          const original = await this.replay(businessId, identity);
          if (original) return original;
        }
        throw error;
      }
      return receipt;
    });
  }
}
