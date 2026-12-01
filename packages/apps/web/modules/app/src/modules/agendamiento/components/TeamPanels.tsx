import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { initialsOf } from "@/modules/businesses";
import { CloseIcon, GroupIcon, InfoIcon, PencilIcon, PlusIcon, TrashBinIcon } from "@/icons";
import { ConfigPanel } from "@/components/configuration/ConfigPanels";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Button } from "@/elements/ui/button";
import { DAYS, DURATIONS, PERMISSIONS, WEEK, type Day, type Operator, type Professional, type Range } from "../configuration";

const TEAM_LIMIT = 50;

function TeamEditor({ title, description, children, error, onSave, onCancel }: {
  title: string;
  description: string;
  children: ReactNode;
  error: string;
  onSave: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave();
  };
  return (
    <ConfigModal open labelledBy={titleId} onClose={onCancel}>
      <form className="ag-editor" onSubmit={submit}>
        <header className="ag-dialog-header">
          <div>
            <span className="config-panel-eyebrow">EQUIPO DE AGENDAMIENTO</span>
            <h2 id={titleId}>{title}</h2>
            <p>{description}</p>
          </div>
          <Button type="button" size="icon" variant="ghost" className="config-icon-button" onClick={onCancel}>
            <CloseIcon aria-hidden="true" /><span className="sr-only">Cerrar formulario</span>
          </Button>
        </header>
        <div className="ag-dialog-body">
          {children}
          {error && <p role="alert" className="ag-error">{error}</p>}
        </div>
        <footer className="ag-dialog-footer ag-actions">
          <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button type="submit" className="ag-primary">Aplicar cambios</Button>
        </footer>
      </form>
    </ConfigModal>
  );
}

function ProfessionalEditor({ title, value, onSave, onCancel }: { title: string; value: Professional; onSave: (value: Professional) => void; onCancel: () => void }) {
  const [person, setPerson] = useState(value);
  const [error, setError] = useState("");

  const changeDay = (day: Day, ranges: Range[]) => {
    const others = person.availability.filter((entry) => entry.day !== day);
    setPerson({ ...person, availability: ranges.length ? [...others, { day, ranges }] : others });
  };
  const save = () => {
    const name = person.name.trim();
    const specialty = person.specialty.trim();
    if (!name || !specialty || !person.availability.length) {
      setError("Completa el nombre, la especialidad y al menos un horario de atención.");
      return;
    }
    const availability = person.availability.map(({ day, ranges }) => ({
      day,
      ranges: [...ranges].sort((first, second) => first.start.localeCompare(second.start)),
    })).sort((first, second) => WEEK.indexOf(first.day) - WEEK.indexOf(second.day));
    if (availability.some(({ ranges }) => ranges.some(({ start, end }, index) =>
      !start || !end || start >= end || (index > 0 && start < ranges[index - 1].end),
    ))) {
      setError("Revisa los bloques. La hora de cierre debe ser posterior a la de inicio y los bloques de un día no pueden cruzarse.");
      return;
    }
    onSave({ ...person, name, specialty, availability });
  };

  return (
    <TeamEditor title={title} description="Define sus servicios y los horarios en los que puede recibir citas." error={error} onSave={save} onCancel={onCancel}>
      <div className="ag-fields">
        <div><Label htmlFor="ag-prof-name">Nombre</Label><Input id="ag-prof-name" value={person.name} maxLength={100} onChange={({ target }) => setPerson({ ...person, name: target.value })} /></div>
        <div><Label htmlFor="ag-prof-specialty">Especialidad o servicio</Label><Input id="ag-prof-specialty" value={person.specialty} maxLength={100} onChange={({ target }) => setPerson({ ...person, specialty: target.value })} /></div>
      </div>
      <div>
        <Label htmlFor="ag-slot">Duración del bloque</Label>
        <select className="ag-input" id="ag-slot" value={person.slotMinutes} onChange={({ target }) => setPerson({ ...person, slotMinutes: Number(target.value) as Professional["slotMinutes"] })}>
          {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
        </select>
      </div>
      <fieldset className="ag-availability">
        <legend>Disponibilidad semanal</legend>
        <p className="ag-muted">Agrega varios bloques en un día para dejar espacio entre ellos, por ejemplo para el almuerzo.</p>
        {WEEK.map((day) => {
          const ranges = person.availability.find((entry) => entry.day === day)?.ranges ?? [];
          return (
            <div key={day} className="ag-availability-day">
              <div className="ag-row">
                <strong>{DAYS[day]}</strong>
                <Button type="button" size="sm" variant="ghost" disabled={ranges.length >= 6} onClick={() => changeDay(day, [...ranges, ranges.length ? { start: "", end: "" } : { start: "08:00", end: "17:00" }])}>Añadir bloque<span className="sr-only"> del {DAYS[day].toLowerCase()}</span></Button>
              </div>
              {ranges.length === 0 && <p className="ag-muted">Sin atención</p>}
              {ranges.map((range, index) => (
                <div className="ag-range" key={index}>
                  <label>
                    <span className="sr-only">{DAYS[day]} · Inicio del bloque {index + 1}</span>
                    <input type="time" className="ag-input" value={range.start} required onChange={({ target }) => changeDay(day, ranges.map((item, i) => i === index ? { ...item, start: target.value } : item))} />
                  </label>
                  <label>
                    <span className="sr-only">{DAYS[day]} · Fin del bloque {index + 1}</span>
                    <input type="time" className="ag-input" value={range.end} required onChange={({ target }) => changeDay(day, ranges.map((item, i) => i === index ? { ...item, end: target.value } : item))} />
                  </label>
                  <Button type="button" size="sm" variant="ghost" onClick={() => changeDay(day, ranges.filter((_, i) => i !== index))}>Quitar<span className="sr-only"> bloque {index + 1} del {DAYS[day].toLowerCase()}</span></Button>
                </div>
              ))}
            </div>
          );
        })}
      </fieldset>
    </TeamEditor>
  );
}

function OperatorEditor({ title, value, professionals, operators, onSave, onCancel }: {
  title: string;
  value: Operator;
  professionals: Professional[];
  operators: Operator[];
  onSave: (value: Operator) => void;
  onCancel: () => void;
}) {
  const [operator, setOperator] = useState(value);
  const [error, setError] = useState("");
  const save = () => {
    const name = operator.name.trim();
    const email = operator.email.trim().toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Escribe el nombre y un correo válido.");
      return;
    }
    if (operators.some((existing) => existing.id !== operator.id && existing.email === email)) {
      setError("Ya hay un operador con ese correo.");
      return;
    }
    if (!operator.professionalIds.length || !operator.permissions.length) {
      setError("Selecciona al menos un profesional y un permiso.");
      return;
    }
    onSave({ ...operator, name, email });
  };
  return (
    <TeamEditor title={title} description="Selecciona los profesionales y los permisos de este operador." error={error} onSave={save} onCancel={onCancel}>
      <div className="ag-fields ag-operator-fields">
        <div><Label htmlFor="ag-op-name">Nombre</Label><Input id="ag-op-name" value={operator.name} maxLength={100} onChange={({ target }) => setOperator({ ...operator, name: target.value })} /></div>
        <div><Label htmlFor="ag-op-email">Correo electrónico</Label><Input type="email" id="ag-op-email" value={operator.email} maxLength={254} onChange={({ target }) => setOperator({ ...operator, email: target.value })} /></div>
      </div>
      <fieldset className="ag-choices">
        <legend>Profesionales asignados</legend>
        <div className="ag-choice-list">
          {professionals.map(({ id, name }) => (
            <label key={id}>
              <input type="checkbox" checked={operator.professionalIds.includes(id)} onChange={({ target }) => setOperator({ ...operator, professionalIds: target.checked ? [...operator.professionalIds, id] : operator.professionalIds.filter((item) => item !== id) })} />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="ag-choices">
        <legend>Permisos de navegación</legend>
        <div className="ag-choice-list ag-permission-list">
          {(Object.keys(PERMISSIONS) as Operator["permissions"]).map((permission) => (
            <label key={permission}>
              <input type="checkbox" checked={operator.permissions.includes(permission)} onChange={({ target }) => setOperator({ ...operator, permissions: target.checked ? [...operator.permissions, permission] : operator.permissions.filter((item) => item !== permission) })} />
              {PERMISSIONS[permission]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="ag-check">
        <input type="checkbox" checked={operator.active} onChange={({ target }) => setOperator({ ...operator, active: target.checked })} />
        Operador activo
      </label>
    </TeamEditor>
  );
}

function TeamToolbar({ count, singular, plural, addLabel, disabled, onAdd }: {
  count: number;
  singular: string;
  plural: string;
  addLabel: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="ag-team-toolbar">
      <div>
        <span className="config-panel-badge">Solo Agendamiento</span>
        <span className="ag-muted">{count} {count === 1 ? singular : plural}</span>
      </div>
      <Button type="button" className="ag-primary" startIcon={<PlusIcon aria-hidden="true" />} disabled={disabled} onClick={onAdd}>{addLabel}</Button>
    </div>
  );
}

function TeamEmpty({ title, children, addLabel, disabled, onAdd }: {
  title: string;
  children: ReactNode;
  addLabel: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  return (
    <ConfigPanel className="ag-team-empty">
      <div className="ag-team-scene" aria-hidden="true">
        <span><GroupIcon /></span><span><PlusIcon /></span><span><GroupIcon /></span>
      </div>
      <h2>{title}</h2>
      <p className="ag-muted">{children}</p>
      <Button type="button" variant="outline" disabled={disabled} onClick={onAdd}>{addLabel}</Button>
    </ConfigPanel>
  );
}

function TeamActions({ name, disabled, deleteDisabled, onEdit, onDelete }: {
  name: string;
  disabled: boolean;
  deleteDisabled?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="ag-team-actions">
      <Button type="button" size="icon" variant="ghost" className="config-icon-button" disabled={disabled} onClick={onEdit}>
        <PencilIcon aria-hidden="true" /><span className="sr-only">Editar {name}</span>
      </Button>
      <Button type="button" size="icon" variant="ghost" className="config-icon-button" disabled={disabled || deleteDisabled} onClick={onDelete}>
        <TrashBinIcon aria-hidden="true" /><span className="sr-only">Eliminar {name}</span>
      </Button>
    </div>
  );
}

interface TeamProps<T> {
  items: T[];
  onChange: (items: T[]) => void;
  onEditing: (editing: boolean) => void;
  disabled: boolean;
}

function upsert<T extends { id: string }>(items: T[], value: T) {
  return items.some((item) => item.id === value.id) ? items.map((item) => item.id === value.id ? value : item) : [...items, value];
}

export function ProfessionalsPanel({ items, onChange, onEditing, disabled, suggestedAvailability, operators, slotMinutes }: TeamProps<Professional> & {
  suggestedAvailability: Professional["availability"];
  operators: Operator[];
  slotMinutes: Professional["slotMinutes"];
}) {
  const [editing, setEditing] = useState<Professional | null>(null);
  const edit = (person: Professional | null) => {
    setEditing(person);
    onEditing(person !== null);
  };
  const create = () => edit({
    id: crypto.randomUUID(), name: "", specialty: "", slotMinutes,
    availability: suggestedAvailability,
  });
  return (
    <>
      <TeamToolbar count={items.length} singular="profesional" plural="profesionales" addLabel="Añadir profesional" disabled={Boolean(editing) || disabled || items.length >= TEAM_LIMIT} onAdd={create} />
      {!items.length && !editing && (
        <TeamEmpty title="Tu equipo de atención" addLabel="Agregar primer profesional" disabled={disabled} onAdd={create}>
          Agrega al menos un profesional y define las franjas en que puede recibir citas.
        </TeamEmpty>
      )}
      {items.length > 0 && (
        <ul className="ag-list">
          {items.map((person) => {
            const assigned = operators.some((operator) => operator.professionalIds.includes(person.id));
            return (
              <li key={person.id} className="ag-team-card">
                <span className="ag-team-avatar" aria-hidden="true">{initialsOf(person.name)}</span>
                <div>
                  <div className="ag-team-heading">
                    <strong className="ag-team-name">{person.name}</strong>
                    <span className="ag-chip">{person.slotMinutes} min por bloque</span>
                  </div>
                  <p className="ag-muted">{person.specialty}</p>
                  <div className="ag-chip-list">
                    {person.availability.map(({ day }) => <span key={day} className="ag-chip">{DAYS[day]}</span>)}
                  </div>
                  {assigned && <p className="ag-muted">Quita las asignaciones de este profesional antes de eliminarlo.</p>}
                </div>
                <TeamActions
                  name={person.name}
                  disabled={Boolean(editing) || disabled}
                  deleteDisabled={assigned}
                  onEdit={() => edit(person)}
                  onDelete={() => onChange(items.filter(({ id }) => id !== person.id))}
                />
              </li>
            );
          })}
        </ul>
      )}
      {editing && <ProfessionalEditor key={editing.id} title={items.some((item) => item.id === editing.id) ? "Editar profesional" : "Nuevo profesional"} value={editing} onCancel={() => edit(null)} onSave={(person) => { onChange(upsert(items, person)); edit(null); }} />}
    </>
  );
}

export function OperatorsPanel({ items, onChange, onEditing, disabled, professionals }: TeamProps<Operator> & { professionals: Professional[] }) {
  const [editing, setEditing] = useState<Operator | null>(null);
  const edit = (operator: Operator | null) => {
    setEditing(operator);
    onEditing(operator !== null);
  };
  const create = () => edit({ id: crypto.randomUUID(), name: "", email: "", professionalIds: [], permissions: ["home", "agenda"], active: true });
  return (
    <>
      <TeamToolbar count={items.length} singular="operador" plural="operadores" addLabel="Añadir operador" disabled={Boolean(editing) || disabled || !professionals.length || items.length >= TEAM_LIMIT} onAdd={create} />
      {!items.length && !editing && (
        <TeamEmpty title="La atención empieza con tu equipo" addLabel="Agregar primer operador" disabled={disabled || !professionals.length} onAdd={create}>
          {professionals.length
            ? "Agrega operadores y asigna las agendas que pueden gestionar. También puedes continuar sin operadores."
            : "Añade primero un profesional para poder asignar su agenda a un operador."}
        </TeamEmpty>
      )}
      {items.length > 0 && (
        <ul className="ag-list">
          {items.map((operator) => (
            <li key={operator.id} className="ag-team-card">
              <span className="ag-team-avatar" aria-hidden="true">{initialsOf(operator.name)}</span>
              <div>
                <div className="ag-team-heading">
                  <strong className="ag-team-name">{operator.name}</strong>
                  <span className="ag-chip">{operator.active ? "Activo" : "Inactivo"}</span>
                </div>
                <p className="ag-muted">{operator.email}</p>
                <div className="ag-chip-list">
                  {professionals.filter(({ id }) => operator.professionalIds.includes(id)).map(({ id, name }) => <span key={id} className="ag-chip ag-assignment">{name}</span>)}
                </div>
                <p className="ag-team-permissions">{operator.permissions.map((permission) => PERMISSIONS[permission]).join(" · ")}</p>
              </div>
              <TeamActions
                name={operator.name}
                disabled={Boolean(editing) || disabled}
                onEdit={() => edit(operator)}
                onDelete={() => onChange(items.filter(({ id }) => id !== operator.id))}
              />
            </li>
          ))}
        </ul>
      )}
      <aside className="ag-team-note">
        <InfoIcon aria-hidden="true" />
        <div><strong>Asignaciones y permisos</strong><p>Las agendas y las secciones que puede gestionar cada operador se definen por separado.</p></div>
      </aside>
      {editing && <OperatorEditor key={editing.id} title={items.some((item) => item.id === editing.id) ? "Editar operador" : "Nuevo operador"} value={editing} professionals={professionals} operators={items} onCancel={() => edit(null)} onSave={(operator) => { onChange(upsert(items, operator)); edit(null); }} />}
    </>
  );
}
