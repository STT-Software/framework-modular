import { useState, type FormEvent, type ReactNode } from "react";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { DAYS, DURATIONS, PERMISSIONS, WEEK, type Day, type Operator, type Professional, type Range, type SetupState } from "../configuration";

const TEAM_LIMIT = 50;

function TeamEditor({ children, error, onSave, onCancel }: { children: ReactNode; error: string; onSave: () => void; onCancel: () => void }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave();
  };
  return (
    <form className="ag-editor" onSubmit={submit}>
      {children}
      {error && <p role="alert" className="ag-error">{error}</p>}
      <div className="ag-actions">
        <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
        <Button type="submit">Aplicar cambios</Button>
      </div>
    </form>
  );
}

function ProfessionalEditor({ value, onSave, onCancel }: { value: Professional; onSave: (value: Professional) => void; onCancel: () => void }) {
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
    <TeamEditor error={error} onSave={save} onCancel={onCancel}>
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

function OperatorEditor({ value, professionals, operators, onSave, onCancel }: {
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
    <TeamEditor error={error} onSave={save} onCancel={onCancel}>
      <div className="ag-fields">
        <div><Label htmlFor="ag-op-name">Nombre</Label><Input id="ag-op-name" value={operator.name} maxLength={100} onChange={({ target }) => setOperator({ ...operator, name: target.value })} /></div>
        <div><Label htmlFor="ag-op-email">Correo electrónico</Label><Input type="email" id="ag-op-email" value={operator.email} maxLength={254} onChange={({ target }) => setOperator({ ...operator, email: target.value })} /></div>
      </div>
      <fieldset className="ag-choices">
        <legend>Profesionales asignados</legend>
        {professionals.map(({ id, name }) => (
          <label key={id}>
            <input type="checkbox" checked={operator.professionalIds.includes(id)} onChange={({ target }) => setOperator({ ...operator, professionalIds: target.checked ? [...operator.professionalIds, id] : operator.professionalIds.filter((item) => item !== id) })} />
            {name}
          </label>
        ))}
      </fieldset>
      <fieldset className="ag-choices">
        <legend>Permisos de navegación</legend>
        {(Object.keys(PERMISSIONS) as Operator["permissions"]).map((permission) => (
          <label key={permission}>
            <input type="checkbox" checked={operator.permissions.includes(permission)} onChange={({ target }) => setOperator({ ...operator, permissions: target.checked ? [...operator.permissions, permission] : operator.permissions.filter((item) => item !== permission) })} />
            {PERMISSIONS[permission]}
          </label>
        ))}
      </fieldset>
      <label className="ag-toggle">
        <input type="checkbox" checked={operator.active} onChange={({ target }) => setOperator({ ...operator, active: target.checked })} />
        Operador activo
      </label>
    </TeamEditor>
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

export function ProfessionalsPanel({ items, onChange, onEditing, disabled, schedule, operators, slotMinutes }: TeamProps<Professional> & {
  schedule: SetupState["schedule"];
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
    availability: WEEK.filter((day) => schedule.days[day].open).map((day) => ({ day, ranges: schedule.days[day].ranges })),
  });
  return (
    <>
      <div className="ag-row">
        <h2>Equipo de atención</h2>
        <Button type="button" variant="outline" size="sm" disabled={Boolean(editing) || disabled || items.length >= TEAM_LIMIT} onClick={create}>Añadir profesional</Button>
      </div>
      {!items.length && !editing && <p className="ag-note">Añade al menos un profesional para completar la configuración.</p>}
      {items.length > 0 && (
        <ul className="ag-list">
          {items.map((person) => {
            const assigned = operators.some((operator) => operator.professionalIds.includes(person.id));
            return (
              <li key={person.id} className="ag-team-row">
                <div><strong>{person.name}</strong><p className="ag-muted">{person.specialty} · {person.slotMinutes} min · {person.availability.map(({ day }) => DAYS[day]).join(", ")}</p>
                  {assigned && <p className="ag-muted">Quita las asignaciones de este profesional antes de eliminarlo.</p>}
                </div>
                <div className="ag-actions">
                  <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing) || disabled} onClick={() => edit(person)}>Editar</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing) || disabled || assigned} onClick={() => onChange(items.filter(({ id }) => id !== person.id))}>Eliminar</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <ProfessionalEditor key={editing.id} value={editing} onCancel={() => edit(null)} onSave={(person) => { onChange(upsert(items, person)); edit(null); }} />}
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
      <div className="ag-row">
        <h2>Gestión de la agenda</h2>
        <Button type="button" variant="outline" size="sm" disabled={Boolean(editing) || disabled || !professionals.length || items.length >= TEAM_LIMIT} onClick={create}>Añadir operador</Button>
      </div>
      {!items.length && !editing && (
        <p className="ag-note">{professionals.length ? "Puedes continuar con tu cuenta de administrador o añadir operadores." : "Añade primero un profesional si vas a asignar operadores."}</p>
      )}
      {items.length > 0 && (
        <ul className="ag-list">
          {items.map((operator) => (
            <li key={operator.id} className="ag-team-row">
              <div><strong>{operator.name}</strong><p className="ag-muted">{operator.email} · {operator.active ? "Activo" : "Inactivo"}</p>
                <p className="ag-muted">{professionals.filter(({ id }) => operator.professionalIds.includes(id)).map(({ name }) => name).join(", ")}</p>
              </div>
              <div className="ag-actions">
                <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing) || disabled} onClick={() => edit(operator)}>Editar</Button>
                <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing) || disabled} onClick={() => onChange(items.filter(({ id }) => id !== operator.id))}>Eliminar</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <OperatorEditor key={editing.id} value={editing} professionals={professionals} operators={items} onCancel={() => edit(null)} onSave={(operator) => { onChange(upsert(items, operator)); edit(null); }} />}
    </>
  );
}
