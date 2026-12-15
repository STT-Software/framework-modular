export const STEPS = [
  { id: "profile", short: "Perfil", title: "Perfil de atención", icon: "list", description: "Selecciona el perfil que mejor representa los servicios que atiendes por cita." },
  { id: "professionals", short: "Equipo", title: "Profesionales", icon: "time", description: "Define quién atiende las citas, cuánto duran sus bloques y en qué horarios están disponibles." },
  { id: "rules", short: "Reglas", title: "Reglas de citas", icon: "file", description: "Configura los valores generales de las citas y las opciones que ofrecerás por WhatsApp." },
  { id: "operators", short: "Operadores", title: "Operadores", icon: "key", description: "Si delegas la gestión de la agenda, registra a los operadores y define qué profesionales puede gestionar cada uno." },
  { id: "review", short: "Revisión", title: "Revisión", icon: "check", description: "Revisa el perfil, el equipo y las reglas antes de guardar la configuración de Agendamiento." },
] as const;

export type Step = (typeof STEPS)[number]["id"];

export const PROFILES = {
  health: { label: "Salud y bienestar", description: "Consultorios, terapias y atención clínica." },
  beauty: { label: "Belleza y estética", description: "Peluquerías, barberías, spas y servicios estéticos." },
  services: { label: "Servicios profesionales", description: "Asesorías, visitas técnicas y consultorías." },
  education: { label: "Educación", description: "Clases, tutorías y sesiones de formación." },
  custom: { label: "Personalizado", description: "Otros servicios que se atienden por cita." },
} as const;
export const DURATIONS = [30, 45, 60, 90] as const;
export const REMINDER_HOURS = [2, 12, 24, 48] as const;
export const MODALITIES = { in_person: "Presencial", virtual: "Virtual" } as const;
export const RULE_MODALITIES = { ...MODALITIES, both: "Presencial y virtual" } as const;
export const DAYS = { mon: "Lunes", tue: "Martes", wed: "Miércoles", thu: "Jueves", fri: "Viernes", sat: "Sábado", sun: "Domingo" } as const;
export const PERMISSIONS = {
  home: "Inicio",
  agenda: "Agenda",
  calendar: "Calendario",
  create: "Crear citas",
  chats: "Chats",
  analytics: "Estadísticas",
  availability: "Disponibilidad",
} as const;
export const OPERATION_PERMISSIONS = Object.keys(PERMISSIONS)
  .filter((key): key is Exclude<keyof typeof PERMISSIONS, "chats"> => key !== "chats");

export type Day = keyof typeof DAYS;
export const WEEK = Object.keys(DAYS) as Day[];
export interface Range {
  start: string;
  end: string;
}
export interface Professional {
  id: string;
  name: string;
  specialty: string;
  slotMinutes: (typeof DURATIONS)[number];
  availability: { day: Day; ranges: Range[] }[];
}
export interface Operator {
  id: string;
  name: string;
  email: string;
  professionalIds: string[];
  permissions: (keyof typeof PERMISSIONS)[];
  active: boolean;
}
export interface Rules {
  durationMinutes: Professional["slotMinutes"];
  modality: keyof typeof RULE_MODALITIES;
  reminderHours: (typeof REMINDER_HOURS)[number];
  allowCancelByWhatsApp: boolean;
  allowRescheduleByWhatsApp: boolean;
}
export interface Settings {
  profile: keyof typeof PROFILES;
  professionals: Professional[];
  rules: Rules;
  operators: Operator[];
}

export interface SetupState {
  business: { id: string; name: string };
  suggestedAvailability: Professional["availability"];
  configuration: Settings & { revision: number; currentStep: Step; visitedSteps: Step[]; readyAt: string | null };
}

export function settingsOf({ profile, professionals, operators, rules }: Settings): Settings {
  return { profile, professionals, operators, rules };
}
