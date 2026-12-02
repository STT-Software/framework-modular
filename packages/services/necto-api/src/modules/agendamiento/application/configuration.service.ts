import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { DomainError } from '../../../platform/errors/domain-error';
import { AdministeredBusinessProfiles } from '../../businesses/public';
import { BusinessScheduleReader, ModuleSetupStatusRegistry, ModuleSetupStatusSource } from '../../business-setup/public';
import { localTime } from '../domain/appointment';
import { AppointmentRepository } from '../domain/appointment.repository';
import {
  AGENDAMIENTO_MODULE_ID, ConfigurationConflict, DAYS, STEPS, initialConfiguration, validateSettings,
  type Configuration, type Settings, type SetupStep,
} from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';
import { AgendamientoWrites } from './agendamiento-writes';
import { assertProfessionalSchedules } from './professional-schedules';

class BusinessUnavailable extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'business-not-found';
  constructor() { super('Business not found'); }
}

interface WriteConfiguration extends Settings {
  revision: number;
  currentStep: SetupStep;
}

@Injectable()
export class AgendamientoConfigurationService extends ModuleSetupStatusSource implements OnModuleInit {
  readonly moduleId = AGENDAMIENTO_MODULE_ID;

  constructor(
    private readonly repository: AgendamientoRepository,
    private readonly businesses: AdministeredBusinessProfiles,
    private readonly schedules: BusinessScheduleReader,
    private readonly registry: ModuleSetupStatusRegistry,
    private readonly clock: Clock,
    private readonly appointments: AppointmentRepository,
    private readonly writes: AgendamientoWrites,
  ) { super(); }

  onModuleInit(): void {
    this.registry.register(this);
  }

  async statusOf(businessId: string) {
    const config = await this.repository.find(businessId);
    return {
      ready: config?.readyAt != null,
      summary: { professionalCount: config?.professionals.length ?? 0, operatorCount: config?.operators.length ?? 0 },
    };
  }

  async get(email: string, businessId: string) {
    const context = await this.contextOf(email, businessId);
    const configuration = await this.repository.find(businessId) ?? initialConfiguration(context.category);
    return { business: context.business, suggestedAvailability: context.suggestedAvailability, configuration };
  }

  async save(email: string, businessId: string, input: WriteConfiguration, complete = false) {
    return this.writes.run(businessId, () => this.saveConfiguration(email, businessId, input, complete));
  }

  private async saveConfiguration(email: string, businessId: string, input: WriteConfiguration, complete: boolean) {
    const context = await this.contextOf(email, businessId);
    const previous = await this.repository.find(businessId) ?? initialConfiguration(context.category);
    if (input.revision !== previous.revision) throw new ConfigurationConflict();
    const settings: Settings = {
      profile: input.profile,
      rules: { ...input.rules },
      professionals: input.professionals.map(person => ({
        ...person,
        availability: person.availability.map(({ day, ranges }) => ({ day, ranges: ranges.map(range => ({ ...range })) })),
      })),
      operators: input.operators.map(operator => ({ ...operator })),
    };
    validateSettings(settings, complete || previous.readyAt != null, previous.operators);
    const now = this.clock.now();
    await assertProfessionalSchedules(this.appointments, businessId, localTime(now, context.timezone), previous.professionals, settings.professionals);
    const currentStep = complete ? 'review' : input.currentStep;
    const configuration: Configuration = {
      ...settings,
      revision: input.revision + 1,
      currentStep,
      visitedSteps: STEPS.filter(step => step === currentStep || step === previous.currentStep || previous.visitedSteps.includes(step)),
      readyAt: previous.readyAt ?? (complete ? now : null),
    };
    await this.repository.save(businessId, input.revision, configuration);
    return { business: context.business, suggestedAvailability: context.suggestedAvailability, configuration };
  }

  private async contextOf(email: string, id: string) {
    const business = await this.businesses.find(email, id);
    if (!business || !business.modules.includes(AGENDAMIENTO_MODULE_ID)) throw new BusinessUnavailable();
    const { name, category, timezone } = business;
    const { days } = await this.schedules.forModule(id, AGENDAMIENTO_MODULE_ID, timezone);
    const suggestedAvailability = DAYS
      .filter(day => days[day].open)
      .map(day => ({ day, ranges: days[day].ranges }));
    return { business: { id, name }, category, timezone, suggestedAvailability };
  }
}
