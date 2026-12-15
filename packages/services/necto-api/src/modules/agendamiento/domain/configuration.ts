import { DomainError } from '../../../platform/errors/domain-error';

export const AGENDAMIENTO_MODULE_ID = 'agendamiento';
export const STEPS = ['profile', 'professionals', 'rules', 'operators', 'review'] as const;
export const PROFILES = ['health', 'beauty', 'services', 'education', 'custom'] as const;
export const MODALITIES = ['in_person', 'virtual'] as const;
export const DURATIONS = [30, 45, 60, 90] as const;
export const REMINDER_HOURS = [2, 12, 24, 48] as const;
export const PERMISSIONS = ['home', 'agenda', 'calendar', 'create', 'chats', 'analytics', 'availability'] as const;
export const OPERATION_VIEWS = PERMISSIONS.filter(view => view !== 'chats');
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export type SetupStep = typeof STEPS[number];
export type Profile = typeof PROFILES[number];
export type Permission = typeof PERMISSIONS[number];
export type OperationView = typeof OPERATION_VIEWS[number];
export type Day = typeof DAYS[number];

export interface Workday {
  day: Day;
  ranges: { start: string; end: string }[];
}
export interface Professional {
  id: string;
  name: string;
  specialty: string;
  slotMinutes: typeof DURATIONS[number];
  availability: Workday[];
}
export interface Operator {
  id: string;
  name: string;
  email: string;
  professionalIds: string[];
  permissions: Permission[];
  active: boolean;
}
export interface Rules {
  durationMinutes: typeof DURATIONS[number];
  modality: typeof MODALITIES[number] | 'both';
  reminderHours: typeof REMINDER_HOURS[number];
  allowCancelByWhatsApp: boolean;
  allowRescheduleByWhatsApp: boolean;
}
export interface Settings {
  profile: Profile;
  professionals: Professional[];
  operators: Operator[];
  rules: Rules;
}
export interface Configuration extends Settings {
  revision: number;
  currentStep: SetupStep;
  visitedSteps: SetupStep[];
  readyAt: Date | null;
}

export class ConfigurationError extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'agendamiento-invalid-configuration';
  constructor(readonly fields: Record<string, string[]>) {
    super('Review the scheduling configuration');
  }
}
export class ConfigurationConflict extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'agendamiento-concurrent-change';
  constructor() {
    super('The scheduling configuration has changed');
  }
}

export function initialConfiguration(category: string): Configuration {
  const profile: Profile = category === 'health-wellness' ? 'health' : category === 'professional-services' ? 'services' : 'custom';
  return {
    profile, professionals: [], operators: [],
    rules: { durationMinutes: 30, modality: 'in_person', reminderHours: 24, allowCancelByWhatsApp: true, allowRescheduleByWhatsApp: true },
    currentStep: STEPS[0], visitedSteps: [], revision: 0, readyAt: null,
  };
}

export function validateSettings(settings: Settings, requireProfessionals: boolean, previousOperators: readonly Operator[] = []): void {
  const fields: Record<string, string[]> = {};
  if (requireProfessionals && !settings.professionals.length) fields.professionals = ['Add at least one professional.'];
  const professionals = new Set<string>();
  settings.professionals.forEach((professional, index) => {
    const field = `professionals.${index}`;
    if (professionals.has(professional.id)) fields[`${field}.id`] = ['Professional IDs must be unique.'];
    professionals.add(professional.id);
    const days = new Set<Day>();
    professional.availability.forEach(({ day, ranges }, dayIndex) => {
      const path = `${field}.availability.${dayIndex}`;
      if (days.has(day)) fields[`${path}.day`] = ['Days must be unique.'];
      days.add(day);
      const sorted = [...ranges].sort((a, b) => a.start.localeCompare(b.start));
      const invalid = sorted.some(({ start, end }, i) => end <= start || (i > 0 && start < sorted[i - 1].end));
      if (invalid) fields[`${path}.ranges`] = ['Opening hours must be ordered and must not overlap.'];
    });
    if (!professional.availability.some(({ ranges }) => ranges.length)) {
      fields[`${field}.availability`] = ['Add at least one day with opening hours.'];
    }
  });
  const emails = new Set<string>();
  const operators = new Set<string>();
  settings.operators.forEach((operator, index) => {
    const field = `operators.${index}`;
    if (operators.has(operator.id)) fields[`${field}.id`] = ['Operator IDs must be unique.'];
    operators.add(operator.id);
    const email = operator.email.trim().toLowerCase();
    if (emails.has(email)) fields[`${field}.email`] = ['Operator email must be unique.'];
    emails.add(email);
    if (operator.professionalIds.some(id => !professionals.has(id))) fields[`${field}.professionalIds`] = ['Select existing professionals.'];
    if (!operator.permissions.some(permission => permission !== 'chats')) {
      const previous = previousOperators.find(item => item.id === operator.id && item.email === email);
      const preservesLegacyAccess = operator.permissions.includes('chats') &&
        previous?.permissions.length === 1 && previous.permissions[0] === 'chats';
      if (!preservesLegacyAccess) fields[`${field}.permissions`] = ['Select at least one available operation view.'];
    }
  });
  if (Object.keys(fields).length) throw new ConfigurationError(fields);
}
