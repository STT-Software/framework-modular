import { Button } from "@/elements/ui/button";
import { categoryLabel, type CategoryId } from "@/modules/businesses";
import { BoardArt, GuideFigure } from "@/components/configuration/GuideFigure";
import { DAYS, DURATIONS, MODALITIES, PERMISSIONS, PROFILES, REMINDER_HOURS, STEPS, WEEK, type Rules, type Settings, type SetupState, type Step } from "../configuration";

export function BusinessPanel({ business }: Pick<SetupState, "business">) {
  const fields = [
    ["Nombre del negocio", business.name],
    ["Categoría", categoryLabel(business.category as CategoryId, business.categoryOther)],
    ["Teléfono", business.phone],
    ["Correo de atención", business.supportEmail],
    ["Dirección", business.address],
    ["Zona horaria", business.timezone],
  ];
  return (
    <>
      <h2>Información del negocio</h2>
      <p className="ag-muted">Estos datos se administran en la configuración base del negocio.</p>
      <dl className="ag-list">
        {fields.map(([label, value]) => <div className="ag-row ag-record" key={label}><dt>{label}</dt><dd>{value || "Sin registrar"}</dd></div>)}
      </dl>
    </>
  );
}

export function SchedulePanel({ schedule, timezone }: { schedule: SetupState["schedule"]; timezone: string }) {
  return (
    <>
      <h2>Horario semanal</h2>
      <p className="ag-muted">{schedule.inherit ? "Horario general del negocio" : "Horario de Agendamiento"} · {timezone}</p>
      <dl className="ag-list">
        {WEEK.map((day) => (
          <div className="ag-row ag-record" key={day}>
            <dt>{DAYS[day]}</dt>
            <dd>{schedule.days[day].open ? schedule.days[day].ranges.map(({ start, end }) => `${start} – ${end}`).join(" / ") : "Cerrado"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function ProfilePanel({ profile, onChange }: { profile: Settings["profile"]; onChange: (profile: Settings["profile"]) => void }) {
  return (
    <fieldset className="ag-profiles">
      <legend>¿Qué clase de citas atiendes?</legend>
      {(Object.keys(PROFILES) as Settings["profile"][]).map((id) => (
        <label key={id} className="ag-profile">
          <input type="radio" name="ag-profile" checked={profile === id} onChange={() => onChange(id)} />
          <span><strong>{PROFILES[id].label}</strong><small>{PROFILES[id].description}</small></span>
        </label>
      ))}
    </fieldset>
  );
}

export function RulesPanel({ rules, onChange }: { rules: Rules; onChange: (change: Partial<Rules>) => void }) {
  return (
    <>
      <h2>Valores generales</h2>
      <div className="ag-fields">
        <label>Duración de la cita
          <select className="ag-input" value={rules.durationMinutes} onChange={({ target }) => onChange({ durationMinutes: Number(target.value) as Rules["durationMinutes"] })}>
            {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutos</option>)}
          </select>
        </label>
        <label>Modalidad principal
          <select className="ag-input" value={rules.modality} onChange={({ target }) => onChange({ modality: target.value as Rules["modality"] })}>
            {Object.entries(MODALITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Recordatorio
          <select className="ag-input" value={rules.reminderHours} onChange={({ target }) => onChange({ reminderHours: Number(target.value) as Rules["reminderHours"] })}>
            {REMINDER_HOURS.map((hours) => <option key={hours} value={hours}>{hours} horas antes</option>)}
          </select>
        </label>
      </div>
      <fieldset className="ag-availability">
        <legend>Preferencias de WhatsApp</legend>
        <label className="ag-toggle">
          <input type="checkbox" checked={rules.allowCancelByWhatsApp} onChange={({ target }) => onChange({ allowCancelByWhatsApp: target.checked })} />
          Permitir cancelar citas
        </label>
        <label className="ag-toggle">
          <input type="checkbox" checked={rules.allowRescheduleByWhatsApp} onChange={({ target }) => onChange({ allowRescheduleByWhatsApp: target.checked })} />
          Permitir reprogramar citas
        </label>
      </fieldset>
    </>
  );
}

export function ReviewPanel({ settings, goTo, disabled }: { settings: Settings; goTo: (step: Step) => void; disabled: boolean }) {
  const { profile, professionals, rules, operators } = settings;
  return (
    <>
      <h2>Resumen de la configuración</h2>
      <div className="ag-review">
        <section>
          <div className="ag-row"><h3>Perfil de atención</h3><Button size="sm" variant="ghost" disabled={disabled} onClick={() => goTo("profile")}>Editar perfil</Button></div>
          <p>{PROFILES[profile].label}</p>
        </section>
        <section>
          <div className="ag-row"><h3>Profesionales</h3><Button size="sm" variant="ghost" disabled={disabled} onClick={() => goTo("professionals")}>Editar profesionales</Button></div>
          {professionals.length ? (
            <ul className="ag-review-team">
              {professionals.map(({ id, name, specialty, slotMinutes, availability }) => (
                <li key={id}><strong>{name}</strong><p className="ag-muted">{specialty} · {slotMinutes} min por bloque · {availability.length} días de atención</p></li>
              ))}
            </ul>
          ) : <p className="ag-error">Añade al menos un profesional para guardar la configuración.</p>}
        </section>
        <section>
          <div className="ag-row"><h3>Reglas de citas</h3><Button size="sm" variant="ghost" disabled={disabled} onClick={() => goTo("rules")}>Editar reglas</Button></div>
          <p>{rules.durationMinutes} min · {MODALITIES[rules.modality]} · Recordatorio {rules.reminderHours} h antes</p>
          <p className="ag-muted">Cancelar por WhatsApp · {rules.allowCancelByWhatsApp ? "Permitido" : "Desactivado"}</p>
          <p className="ag-muted">Reprogramar por WhatsApp · {rules.allowRescheduleByWhatsApp ? "Permitido" : "Desactivado"}</p>
        </section>
        <section>
          <div className="ag-row"><h3>Operadores</h3><Button size="sm" variant="ghost" disabled={disabled} onClick={() => goTo("operators")}>Editar operadores</Button></div>
          {operators.length ? (
            <ul className="ag-review-team">
              {operators.map(({ id, name, active, professionalIds, permissions }) => (
                <li key={id}>
                  <strong>{name} · {active ? "Activo" : "Inactivo"}</strong>
                  <p className="ag-muted">{professionals.filter((person) => professionalIds.includes(person.id)).map((person) => person.name).join(", ")}</p>
                  <p className="ag-muted">{permissions.map((permission) => PERMISSIONS[permission]).join(", ")}</p>
                </li>
              ))}
            </ul>
          ) : <p className="ag-muted">Sin operadores asignados.</p>}
        </section>
      </div>
    </>
  );
}

const GUIDE = {
  business: { title: "Identifica tu agenda", description: "El nombre y los datos de contacto del negocio serán la referencia de tu configuración." },
  schedule: { title: "Disponibilidad de referencia", description: "Al añadir un profesional, sugerimos el horario configurado para Agendamiento. Puedes adaptarlo a sus jornadas." },
  profile: { title: "Servicios por cita", description: "Elige el perfil que describe la atención habitual de tu negocio." },
  professionals: { title: "Una agenda por profesional", description: "Define varios bloques en un mismo día para respetar pausas y jornadas partidas." },
  rules: { title: "Valores para nuevas citas", description: "La duración general y el bloque de cada profesional se ajustan por separado." },
  operators: { title: "Acceso por profesional", description: "Asigna a cada operador únicamente las agendas que necesita gestionar." },
  review: { title: "Antes de guardar", description: "Comprueba el equipo y los permisos. Puedes volver a un paso y editarlo." },
} satisfies Record<Step, { title: string; description: string }>;

export function SetupGuide({ step, state, settings }: { step: (typeof STEPS)[number]; state: SetupState; settings: Settings }) {
  const { title, description } = GUIDE[step.id];
  return (
    <GuideFigure title={title} description={description} alternative="Resumen visual de la configuración de Agendamiento">
      <BoardArt label="AGENDAMIENTO" title={state.business.name} icon={step.icon} items={[
        { label: "Perfil", value: PROFILES[settings.profile].label, icon: "store" },
        { label: "Profesionales", value: String(settings.professionals.length), icon: "time" },
        { label: "Operadores", value: String(settings.operators.length), icon: "key" },
      ]} />
    </GuideFigure>
  );
}
