import { Injectable } from '@nestjs/common';
import { BusinessAccessChecks, type AccessRole } from '../../business-access/public';
import { BusinessDirectory } from '../../businesses/public';
import { Clock } from '../../../platform/time/clock';
import { AgendaError, addDays, dateValue, daysBetween, localTime, isPast, overlaps, slotStarts, transitions, type Appointment, type AppointmentDraft, type AppointmentStatus, type BookingTime } from '../domain/appointment';
import { AppointmentRepository } from '../domain/appointment.repository';
import { AGENDAMIENTO_MODULE_ID, type Configuration, type Professional, type Rules } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';
import { summarize } from '../domain/insights';
import { OPERATION_VIEWS, type OperationView } from './operator-access.source';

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

function appointmentView({ businessId, createdBy, ...appointment }: Appointment) {
  return appointment;
}

function deny() {
  return new AgendaError('forbidden', 'agenda-access-denied', 'You do not have access to this part of the agenda');
}

function notFound() {
  return new AgendaError('not-found', 'appointment-not-found', 'Appointment not found');
}

@Injectable()
export class AgendamientoOperationService {
  constructor(
    private readonly configurations: AgendamientoRepository,
    private readonly appointments: AppointmentRepository,
    private readonly businesses: BusinessDirectory,
    private readonly access: BusinessAccessChecks,
    private readonly clock: Clock,
  ) {}

  async workspace(actor: Actor) {
    const { name, businessName, timezone, now, views, professionals, settings } = await this.scope(actor);
    const { durationMinutes, modality } = settings.rules;
    return { name, email: actor.email, businessName, timezone, now, views, professionals, defaults: { durationMinutes, modality } };
  }

  async home(actor: Actor) {
    const scope = await this.scope(actor, 'home');
    const today = scope.now.date;
    const admin = actor.role === 'admin';
    const dayRows = await this.rows(scope, today, today);
    const upcomingRows = admin ? await this.rows(scope, today, addDays(today, 7)) : dayRows;
    const upcoming = upcomingRows.filter(row => ['pending', 'confirmed'].includes(row.status) && !isPast(row, scope.now));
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
    return scope.professionals;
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
    if (appointmentId && (await this.findVisible(scope, appointmentId)).professionalId !== professionalId) throw notFound();
    const occupied = await this.appointments.list(actor.businessId, date, date, [professionalId]);
    return slotStarts(professional, date, durationMinutes).map(time => ({
      time,
      available: !isPast({ date, time }, scope.now) && !occupied.some(row => row.id !== appointmentId && row.status !== 'cancelled' && overlaps(row, { date, time, durationMinutes })),
    }));
  }

  async create(actor: Actor, id: string, input: AppointmentDraft) {
    const scope = await this.scope(actor, 'create');
    this.validateBooking(scope, input.professionalId, input);
    const appointment = await this.appointments.insert({
      ...input, id,
      businessId: actor.businessId, createdBy: actor.email, status: 'pending', revision: 1,
    });
    return appointmentView(appointment);
  }

  async detail(actor: Actor, id: string) {
    const scope = await this.scope(actor);
    const appointment = await this.findVisible(scope, id);
    return {
      appointment: appointmentView(appointment),
      allowedStatuses: this.allowedStatuses(appointment, scope.now),
      canReschedule: scope.views.includes('create') && (appointment.status === 'pending' || appointment.status === 'confirmed'),
    };
  }

  async changeStatus(actor: Actor, id: string, revision: number, status: AppointmentStatus) {
    const scope = await this.scope(actor);
    const appointment = await this.findVisible(scope, id);
    if (!this.allowedStatuses(appointment, scope.now).includes(status)) {
      throw new AgendaError('conflict', 'invalid-status-transition', 'This status cannot be applied to the appointment');
    }
    return appointmentView(await this.appointments.replace({ ...appointment, status, revision: revision + 1 }, revision));
  }

  async reschedule(actor: Actor, id: string, revision: number, slot: BookingTime) {
    const scope = await this.scope(actor, 'create');
    const appointment = await this.findVisible(scope, id);
    if (appointment.status !== 'pending' && appointment.status !== 'confirmed') {
      throw new AgendaError('conflict', 'invalid-status-transition', 'This appointment cannot be moved');
    }
    this.validateBooking(scope, appointment.professionalId, slot);
    return appointmentView(await this.appointments.replace({ ...appointment, ...slot, revision: revision + 1 }, revision));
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
      (scope.views.includes('home') && appointment.date === scope.now.date);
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
