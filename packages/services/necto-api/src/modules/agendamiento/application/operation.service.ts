import { DomainError } from '../../../platform/errors/domain-error';
import type { UpcomingAppointments, UpcomingAppointment } from './upcoming-appointments';
import { Injectable } from '@nestjs/common';
import { BusinessAccessChecks, type AccessRole } from '../../business-access/public';
import { BusinessDirectory } from '../../businesses/public';
import { Clock } from '../../../platform/time/clock';
import { AgendaError, OPEN_STATUSES, addDays, dateValue, daysBetween, localTime, isPast, slotAvailability, slotStarts, transitions, type Appointment, type AppointmentDraft, type AppointmentStatus, type BookingTime } from '../domain/appointment';
import { AppointmentRepository } from '../domain/appointment.repository';
import { AGENDAMIENTO_MODULE_ID, ConfigurationConflict, OPERATION_VIEWS, validateSettings, type Configuration, type OperationView, type Professional, type Rules } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';
import { summarize } from '../domain/insights';
import { AgendamientoWrites } from './agendamiento-writes';
import { assertProfessionalSchedules } from './professional-schedules';

interface Actor {
  email: string;
  businessId: string;
  role: AccessRole;
}

interface Scope {
  actor: Actor;
  name: string;
  businessName: string;
  timezone: string;
  now: { date: string; time: string };
  settings: Configuration;
  professionals: Professional[];
  views: readonly OperationView[];
}

type DateFilter = { from: string; to: string; professionalId?: string };
type ProfessionalSchedule = Pick<Professional, 'slotMinutes' | 'availability'>;

function appointmentView({ businessId, createdBy, ...appointment }: Appointment) {
  return appointment;
}

function deny() {
  return new AgendaError('forbidden', 'agenda-access-denied', 'You do not have access to this part of the agenda');
}

function notFound() {
  return new AgendaError('not-found', 'appointment-not-found', 'Appointment not found');
}

function requireRevision(appointment: Appointment, revision: number) {
  if (appointment.revision !== revision) throw new AgendaError('conflict', 'stale-appointment', 'Reload this appointment');
}

@Injectable()
export class AgendamientoOperationService implements UpcomingAppointments {
  constructor(
    private readonly configurations: AgendamientoRepository,
    private readonly appointments: AppointmentRepository,
    private readonly businesses: BusinessDirectory,
    private readonly access: BusinessAccessChecks,
    private readonly clock: Clock,
    private readonly writes: AgendamientoWrites,
  ) {}

  async upcomingForContacts(actor: Actor, phones: ReadonlySet<string>): Promise<UpcomingAppointment[] | null> {
    let scope: Scope;
    try {
      scope = await this.scope(actor);
    } catch (error) {
      if (error instanceof DomainError && (error.kind === 'forbidden' || error.kind === 'not-found' || error.code === 'agenda-setup-required')) return null;
      throw error;
    }
    if (!scope.views.includes('agenda') && !scope.views.includes('calendar')) return null;
    if (!phones.size) return [];

    const names = new Map(scope.professionals.map(person => [person.id, person.name]));
    const instant = this.clock.now();
    const { date, time } = localTime(instant, scope.timezone);
    const end = addDays(date, 7);
    // Bookings start on the minute. Compare both local boundaries with the same subminute offset.
    const before = (row: Appointment, day: string) =>
      isPast(row, { date: day, time }) || (row.date === day && row.time === time && instant.getTime() % 60_000 !== 0);
    const rows = await this.appointments.listOpenFrom(actor.businessId, date, [...names.keys()]);
    const visible: UpcomingAppointment[] = [];
    for (const row of rows) {
      const professional = names.get(row.professionalId);
      const phone = row.clientPhone.replace(/\D/g, '');
      if (!professional || !phones.has(phone) || before(row, date)) continue;
      if (row.status !== 'pending' && row.status !== 'confirmed') continue;
      visible.push({
        id: row.id, date: row.date, time: row.time, status: row.status, professional, phone,
        withinWeek: before(row, end),
      });
    }
    return visible.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  }

  async workspace(actor: Actor) {
    const { name, businessName, timezone, now, views, professionals, settings } = await this.scope(actor);
    const { durationMinutes, modality } = settings.rules;
    return { name, email: actor.email, businessName, timezone, now, views, professionals, defaults: { durationMinutes, modality: modality === 'both' ? 'in_person' : modality } };
  }

  async home(actor: Actor) {
    const scope = await this.scope(actor, 'home');
    const today = scope.now.date;
    const admin = actor.role === 'admin';
    const dayRows = await this.rows(scope, today, today);
    const upcomingRows = admin ? await this.rows(scope, today, addDays(today, 7)) : dayRows;
    const upcoming = upcomingRows.filter(row => OPEN_STATUSES.includes(row.status) && !isPast(row, scope.now));
    const historical = admin ? await this.rows(scope, addDays(today, -6), today) : [];
    const stats = admin ? summarize(historical, scope.professionals, addDays(today, -6), today) : null;
    const completed = historical.filter(row => row.status === 'no_show' || row.status === 'completed');
    const team = admin ? scope.settings.operators.filter(operator => operator.active).map(({ name, email, id }) => {
      const count = historical.filter(row => row.createdBy === email).length;
      return { id, name, count };
    }) : [];
    return {
      today, appointmentsToday: dayRows.filter(row => row.status !== 'cancelled').length,
      pending: dayRows.filter(row => row.status === 'pending').length,
      virtual: dayRows.filter(row => row.status !== 'cancelled' && row.modality === 'virtual').length,
      noShowRate: completed.length ? Math.round(completed.filter(row => row.status === 'no_show').length * 100 / completed.length) : null,
      todayRows: dayRows.map(appointmentView), upcoming: upcoming.slice(0, 8).map(appointmentView),
      stats, team,
    };
  }

  async list(actor: Actor, view: 'agenda' | 'calendar', filter: DateFilter) {
    const scope = await this.scope(actor, view);
    this.validateRange(filter);
    const rows = await this.rows(scope, filter.from, filter.to, filter.professionalId);
    return rows.map(appointmentView);
  }

  async insights(actor: Actor, filter: DateFilter) {
    const scope = await this.scope(actor, 'analytics');
    this.validateRange(filter);
    const list = await this.rows(scope, filter.from, filter.to, filter.professionalId);
    const professionals = filter.professionalId ? [this.professional(scope, filter.professionalId)] : scope.professionals;
    return summarize(list, professionals, filter.from, filter.to);
  }

  async availability(actor: Actor) {
    const scope = await this.scope(actor, 'availability');
    return { revision: scope.settings.revision, professionals: scope.professionals };
  }

  async updateAvailability(actor: Actor, professionalId: string, revision: number, schedule: ProfessionalSchedule) {
    return this.writes.run(actor.businessId, async () => {
      const scope = await this.scope(actor, 'availability');
      const current = this.professional(scope, professionalId);
      if (scope.settings.revision !== revision) throw new ConfigurationConflict();
      const professional = { ...current, ...schedule };
      const professionals = scope.settings.professionals.map(person => person.id === professionalId ? professional : person);
      const configuration = { ...scope.settings, professionals, revision: revision + 1 };
      validateSettings(configuration, true, scope.settings.operators);
      await assertProfessionalSchedules(this.appointments, actor.businessId, scope.now, scope.settings.professionals, professionals);
      await this.configurations.save(actor.businessId, revision, configuration);
      return { revision: configuration.revision, professional };
    });
  }

  async team(actor: Actor) {
    if (actor.role !== 'admin') throw deny();
    const scope = await this.scope(actor);
    return scope.settings.operators;
  }

  async slots(actor: Actor, professionalId: string, date: string, durationMinutes: Rules['durationMinutes'], appointmentId?: string) {
    const scope = await this.scope(actor, 'create');
    const professional = this.professional(scope, professionalId);
    dateValue(date);
    if (appointmentId) {
      const appointment = await this.findVisible(scope, appointmentId);
      if (appointment.professionalId !== professionalId || !OPEN_STATUSES.includes(appointment.status)) throw notFound();
    }
    const occupied = await this.appointments.list(actor.businessId, date, date, [professionalId]);
    return slotAvailability(professional, date, durationMinutes, scope.now, occupied, appointmentId)
      .map(({ time, available }) => ({ time, available }));
  }

  async create(actor: Actor, id: string, input: AppointmentDraft) {
    return this.writes.run(actor.businessId, async () => {
      const scope = await this.scope(actor, 'create');
      this.validateBooking(scope, input.professionalId, input);
      const appointment = await this.appointments.insert({
        ...input, id,
        businessId: actor.businessId, createdBy: actor.email, status: 'pending', revision: 1,
      });
      return appointmentView(appointment);
    });
  }

  async detail(actor: Actor, id: string) {
    const scope = await this.scope(actor);
    const appointment = await this.findVisible(scope, id);
    return {
      appointment: appointmentView(appointment),
      allowedStatuses: this.allowedStatuses(appointment, scope.now),
      canReschedule: scope.views.includes('create') && OPEN_STATUSES.includes(appointment.status),
    };
  }

  async changeStatus(actor: Actor, id: string, revision: number, status: AppointmentStatus) {
    return this.writes.run(actor.businessId, async () => {
      const scope = await this.scope(actor);
      const appointment = await this.findVisible(scope, id);
      requireRevision(appointment, revision);
      if (!this.allowedStatuses(appointment, scope.now).includes(status)) {
        throw new AgendaError('conflict', 'invalid-status-transition', 'This status cannot be applied to the appointment');
      }
      return appointmentView(await this.appointments.replace({ ...appointment, status, revision: revision + 1 }, revision));
    });
  }

  async reschedule(actor: Actor, id: string, revision: number, slot: BookingTime) {
    return this.writes.run(actor.businessId, async () => {
      const scope = await this.scope(actor, 'create');
      const appointment = await this.findVisible(scope, id);
      requireRevision(appointment, revision);
      if (!OPEN_STATUSES.includes(appointment.status)) {
        throw new AgendaError('conflict', 'invalid-status-transition', 'This appointment cannot be moved');
      }
      this.validateBooking(scope, appointment.professionalId, slot);
      return appointmentView(await this.appointments.replace({ ...appointment, ...slot, revision: revision + 1 }, revision));
    });
  }

  private validateRange({ from, to }: DateFilter) {
    const length = daysBetween(from, to);
    if (length < 0 || length > 62) throw new AgendaError('invalid', 'agenda-date-range', 'Select a range of no more than 63 days');
  }

  private professional(scope: Scope, id: string): Professional {
    const professional = scope.professionals.find(item => item.id === id);
    if (!professional) throw new AgendaError('not-found', 'agenda-professional-not-found', 'Professional not found');
    return professional;
  }

  private validateBooking(scope: Scope, id: string, slot: BookingTime) {
    const professional = this.professional(scope, id);
    if (isPast(slot, scope.now) || !slotStarts(professional, slot.date, slot.durationMinutes).includes(slot.time)) {
      throw new AgendaError('invalid', 'agenda-invalid-slot', 'Select an available block in the professional schedule');
    }
  }

  private allowedStatuses(row: Appointment, now: Scope['now']) {
    return transitions[row.status].filter(status => status === 'completed' || status === 'no_show' ? !isPast(now, row) : true);
  }

  private rows(scope: Scope, from: string, to: string, professionalId?: string) {
    const ids = professionalId ? [this.professional(scope, professionalId).id]
      : scope.actor.role === 'operator' ? scope.professionals.map(professional => professional.id) : undefined;
    return this.appointments.list(scope.actor.businessId, from, to, ids);
  }

  private async findVisible(scope: Scope, id: string) {
    const appointment = await this.appointments.find(scope.actor.businessId, id);
    if (!appointment) throw notFound();
    if (scope.actor.role === 'admin') return appointment;
    const visible = scope.professionals.some(professional => professional.id === appointment.professionalId);
    const allowed = scope.views.includes('agenda') || scope.views.includes('calendar') ||
      (scope.views.includes('home') && appointment.date === scope.now.date) ||
      (scope.views.includes('create') && appointment.createdBy === scope.actor.email);
    if (!visible || !allowed) throw notFound();
    return appointment;
  }

  private async scope(actor: Actor, view?: OperationView): Promise<Scope> {
    if (actor.role === 'admin') await this.access.requireAdministrator(actor.email, actor.businessId, AGENDAMIENTO_MODULE_ID);
    else await this.access.requireOperator(actor.email, actor.businessId, AGENDAMIENTO_MODULE_ID);

    const [business, settings] = await Promise.all([this.businesses.find(actor.businessId), this.configurations.find(actor.businessId)]);
    if (!business || business.status !== 'active' || !business.modules.includes(AGENDAMIENTO_MODULE_ID)) throw deny();
    if (!settings?.readyAt) throw new AgendaError('conflict', 'agenda-setup-required', 'Finish the scheduling configuration first');
    const timezone = business.timezone ?? 'America/Bogota';
    const now = localTime(this.clock.now(), timezone);
    if (actor.role === 'admin') {
      return { actor, name: business.boss.name, businessName: business.name, timezone, now, settings, professionals: settings.professionals, views: OPERATION_VIEWS };
    }
    const operator = settings.operators.find(item => item.email === actor.email && item.active);
    if (!operator) throw deny();
    const views = OPERATION_VIEWS.filter(item => operator.permissions.includes(item));
    const professionals = settings.professionals.filter(item => operator.professionalIds.includes(item.id));
    if (!professionals.length || !views.length || (view && !views.includes(view))) throw deny();
    return { actor, name: operator.name, businessName: business.name, timezone, now, settings, professionals, views };
  }
}
