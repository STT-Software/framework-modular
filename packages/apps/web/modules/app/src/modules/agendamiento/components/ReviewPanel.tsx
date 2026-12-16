import { ConfigFacts, ConfigIdentity, ConfigPanel, ConfigPanelHeading, ConfigStats } from "@/components/configuration/ConfigPanels";
import { Button } from "@/elements/ui/button";
import { CalenderIcon, TimeIcon } from "@/icons";
import { initialsOf } from "@/modules/businesses";
import { RULE_MODALITIES, PERMISSIONS, PROFILES, type Settings, type Step } from "../configuration";

export function ReviewPanel({ settings, goTo, disabled }: {
  settings: Settings;
  goTo: (step: Step) => void;
  disabled: boolean;
}) {
  const { profile, professionals, rules, operators } = settings;
  const availableDays = new Set(professionals.flatMap(({ availability }) => availability.map(({ day }) => day)));
  const stats = [
    [professionals.length, "Profesionales"],
    [operators.length, "Operadores"],
    [availableDays.size, "Días con disponibilidad"],
  ] as const;
  const summary = [
    ["Duración de la cita", `${rules.durationMinutes} min`],
    ["Modalidad", RULE_MODALITIES[rules.modality]],
    ["Recordatorio", `${rules.reminderHours} h antes`],
    ["Cancelar por WhatsApp", rules.allowCancelByWhatsApp ? "Permitido" : "Desactivado"],
    ["Reprogramar por WhatsApp", rules.allowRescheduleByWhatsApp ? "Permitido" : "Desactivado"],
  ] as const;
  const editAction = (label: string, step: Step) => (
    <Button size="sm" variant="ghost" className="ag-text-button" disabled={disabled} onClick={() => goTo(step)}>{label}</Button>
  );

  return (
    <>
      <ConfigIdentity
        name={PROFILES[profile].label}
        caption="PERFIL DE ATENCIÓN"
        symbol={<span className="ag-module-symbol" aria-hidden="true"><CalenderIcon /></span>}
        action={editAction("Editar perfil", "profile")}
      />
      <ConfigStats items={stats} />
      <ConfigPanel>
        <ConfigPanelHeading title="Profesionales" action={editAction("Editar profesionales", "professionals")} />
        {professionals.length ? (
          <ul className="ag-review-rows">
            {professionals.map(({ id, name, specialty, slotMinutes, availability }) => (
              <li key={id}>
                <span className="ag-row-icon" aria-hidden="true"><TimeIcon /></span>
                <div>
                  <strong>{name}</strong>
                  <p>{specialty} · {availability.length === 1 ? "1 día" : `${availability.length} días`} de atención</p>
                </div>
                <span className="ag-chip">{slotMinutes} min</span>
              </li>
            ))}
          </ul>
        ) : <p className="ag-error" role="status">Añade al menos un profesional para guardar la configuración.</p>}
      </ConfigPanel>
      <div className="ag-review-columns">
        <ConfigPanel>
          <ConfigPanelHeading title="Reglas" action={editAction("Editar reglas", "rules")} />
          <ConfigFacts items={summary} className="ag-rule-summary" />
        </ConfigPanel>
        <ConfigPanel>
          <ConfigPanelHeading title="Equipo" action={editAction("Editar equipo", "operators")} />
          {operators.length ? (
            <ul className="ag-review-rows">
              {operators.map(({ id, name, active, professionalIds, permissions }) => {
                const views = permissions.filter((permission) => permission !== "chats");
                const status = !active ? "Inactivo" : views.length ? "Activo" : "Sin acceso";
                return (
                  <li key={id}>
                    <span className="ag-team-avatar" aria-hidden="true">{initialsOf(name)}</span>
                    <div>
                      <strong>{name}</strong>
                      <p>{status} · {professionals.filter((person) => professionalIds.includes(person.id)).map((person) => person.name).join(", ")}</p>
                      <p>{views.map((permission) => PERMISSIONS[permission]).join(", ") || "Sin secciones operativas"}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="ag-muted">Sin operadores por ahora. Puedes agregarlos después.</p>}
        </ConfigPanel>
      </div>
    </>
  );
}
