import type { Appointment } from './appointment';

export interface PublicBookingRecord {
  key: string;
  fingerprint: string;
  receipt: Pick<Appointment, 'id' | 'service' | 'date' | 'time' | 'durationMinutes' | 'modality'> & {
    professionalName: string;
    timezone: string;
    status: 'pending';
  };
}

export abstract class AppointmentRepository {
  abstract list(businessId: string, from: string, to: string, professionalIds?: readonly string[]): Promise<Appointment[]>;
  abstract listOpenFrom(businessId: string, from: string, professionalIds: readonly string[]): Promise<Appointment[]>;
  abstract find(businessId: string, id: string): Promise<Appointment | null>;
  abstract findPublicBooking(businessId: string, key: string): Promise<PublicBookingRecord | null>;
  abstract insert(appointment: Appointment, booking?: PublicBookingRecord): Promise<Appointment>;
  abstract replace(appointment: Appointment, expectedRevision: number): Promise<Appointment>;
}
