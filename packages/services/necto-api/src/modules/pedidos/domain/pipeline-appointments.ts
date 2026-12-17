export interface AppointmentLink {
  businessId: string;
  opportunityId: string;
  appointmentId: string;
}

export abstract class PipelineAppointmentsRepository {
  abstract openContacts(businessId: string): Promise<{ opportunityId: string; phone: string }[]>;
  abstract links(businessId: string, appointmentIds: string[]): Promise<AppointmentLink[]>;
  abstract setLink(key: AppointmentLink, linked: boolean, actorId: string): Promise<void>;
}
