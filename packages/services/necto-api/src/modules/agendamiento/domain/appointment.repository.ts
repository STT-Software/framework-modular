import type { Appointment } from './appointment';

export abstract class AppointmentRepository {
  abstract list(businessId: string, from: string, to: string, professionalIds?: readonly string[]): Promise<Appointment[]>;
  abstract listOpenFrom(businessId: string, from: string, professionalIds: readonly string[]): Promise<Appointment[]>;
  abstract find(businessId: string, id: string): Promise<Appointment | null>;
  abstract insert(appointment: Appointment): Promise<Appointment>;
  abstract replace(appointment: Appointment, expectedRevision: number): Promise<Appointment>;
}
