import { BoxIconLine, ListIcon, PlusIcon, ShootingStarIcon, TaskIcon } from "@/icons";
import { ConfigProfileCard } from "@/components/configuration/ConfigProfileCard";
import { ConfigPanel } from "@/components/configuration/ConfigPanels";
import { BoardArt, GuideFigure, TeamArt } from "@/components/configuration/GuideFigure";
import { DURATIONS, RULE_MODALITIES, PROFILES, REMINDER_HOURS, STEPS, type Rules, type Settings, type Step } from "../configuration";

const PROFILE_ICONS = { health: PlusIcon, beauty: ShootingStarIcon, services: BoxIconLine, education: TaskIcon, custom: ListIcon };

export function ProfilePanel({ profile, onChange }: { profile: Settings["profile"]; onChange: (profile: Settings["profile"]) => void }) {
  return (
    <fieldset className="ag-profiles">
      <legend className="sr-only">Perfil de atención de Agendamiento</legend>
      <div className="config-profile-grid">
        {(Object.keys(PROFILES) as Settings["profile"][]).map((id) => {
          const Icon = PROFILE_ICONS[id];
          return (
            <ConfigProfileCard
              key={id}
              name="ag-profile"
              value={id}
              title={PROFILES[id].label}
              description={PROFILES[id].description}
              icon={<Icon />}
              checked={profile === id}
              onSelect={() => onChange(id)}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

export function RulesPanel({ rules, onChange }: { rules: Rules; onChange: (change: Partial<Rules>) => void }) {
  return (
    <ConfigPanel className="ag-rules">
      <fieldset className="ag-rule-group">
        <legend>Valores generales de la cita</legend>
        <div className="ag-fields">
          <label>Duración de la cita
            <select className="ag-input" value={rules.durationMinutes} onChange={({ target }) => onChange({ durationMinutes: Number(target.value) as Rules["durationMinutes"] })}>
              {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutos</option>)}
            </select>
          </label>
          <label>Modalidad de reserva
            <select className="ag-input" value={rules.modality} onChange={({ target }) => onChange({ modality: target.value as Rules["modality"] })}>
              {Object.entries(RULE_MODALITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Recordatorio
            <select className="ag-input" value={rules.reminderHours} onChange={({ target }) => onChange({ reminderHours: Number(target.value) as Rules["reminderHours"] })}>
              {REMINDER_HOURS.map((hours) => <option key={hours} value={hours}>{hours} horas antes</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      <fieldset className="ag-rule-group">
        <legend>Preferencias de WhatsApp</legend>
        <p className="ag-muted ag-permissions-note">Estas preferencias se guardan para cuando se habiliten los recordatorios y las solicitudes por WhatsApp.</p>
        <label className="ag-toggle">
          <span>Permitir cancelar citas</span>
          <input type="checkbox" role="switch" checked={rules.allowCancelByWhatsApp} onChange={({ target }) => onChange({ allowCancelByWhatsApp: target.checked })} />
          <span className="ag-switch" aria-hidden="true" />
        </label>
        <label className="ag-toggle">
          <span>Permitir reprogramar citas</span>
          <input type="checkbox" role="switch" checked={rules.allowRescheduleByWhatsApp} onChange={({ target }) => onChange({ allowRescheduleByWhatsApp: target.checked })} />
          <span className="ag-switch" aria-hidden="true" />
        </label>
      </fieldset>
    </ConfigPanel>
  );
}

const GUIDE = {
  profile: { title: "Servicios por cita", description: "El perfil seleccionado aparece en el resumen de Agendamiento." },
  professionals: { title: "Una agenda por profesional", description: "Define varios bloques en un mismo día para respetar pausas y jornadas partidas." },
  rules: { title: "Valores para nuevas citas", description: "La duración general y el bloque de cada profesional se ajustan por separado." },
  operators: { title: "Acceso por profesional", description: "Asigna a cada operador únicamente las agendas que necesita gestionar." },
  review: { title: "Antes de guardar", description: "Comprueba el equipo y los permisos. Puedes volver a un paso y editarlo." },
} satisfies Record<Step, { title: string; description: string }>;

export function SetupGuide({ step, settings }: { step: (typeof STEPS)[number]; settings: Settings }) {
  const { title, description } = GUIDE[step.id];
  const { professionals, operators, rules } = settings;
  let scene;
  switch (step.id) {
    case "professionals":
    case "operators": {
      const team = step.id === "professionals" ? professionals : operators;
      scene = <TeamArt
        names={team.map(({ name }) => name)}
        total={team.length}
        moduleLabel="AGENDAMIENTO"
        member={step.id === "professionals" ? "professional" : "operator"}
      />;
      break;
    }
    case "rules":
      scene = <BoardArt label="REGLAS DE CITAS" title="Configuración de citas" icon="file" items={[
        { label: "Duración", value: `${rules.durationMinutes} minutos`, icon: "time" },
        { label: "Modalidad", value: RULE_MODALITIES[rules.modality], icon: "store" },
        { label: "Recordatorio", value: `${rules.reminderHours} h antes`, icon: "mail" },
      ]} />;
      break;
    default:
      scene = <BoardArt label="AGENDAMIENTO" title={step.id === "review" ? "Resumen del módulo" : "Perfil de atención"} icon={step.icon} items={[
        { label: "Perfil", value: PROFILES[settings.profile].label, icon: "store" },
        { label: "Profesionales", value: String(professionals.length), icon: "time" },
        { label: "Operadores", value: String(operators.length), icon: "key" },
      ]} />;
  }
  return <GuideFigure title={title} description={description} alternative={`Ilustración de ${step.title.toLowerCase()}`}>{scene}</GuideFigure>;
}
