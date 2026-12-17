import type { AccessRole } from '../../business-access/public';

export interface UpcomingAppointment {
  id: string;
  phone: string;
  date: string;
  time: string;
  professional: string;
  status: 'pending' | 'confirmed';
  withinWeek: boolean;
}

export abstract class UpcomingAppointments {
  abstract upcomingForContacts(
    actor: { businessId: string; email: string; role: AccessRole },
    phones: ReadonlySet<string>,
  ): Promise<UpcomingAppointment[] | null>;
}
