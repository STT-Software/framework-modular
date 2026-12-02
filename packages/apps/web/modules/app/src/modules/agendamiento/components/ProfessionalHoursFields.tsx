import { useId } from "react";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { DAYS, DURATIONS, WEEK, type Day, type Professional, type Range } from "../configuration";
import "./professional-hours.css";

export type ProfessionalHours = Pick<Professional, "availability" | "slotMinutes">;

export function normalizeProfessionalHours(value: ProfessionalHours): ProfessionalHours | null {
  const availability = value.availability.map(({ day, ranges }) => ({
    day,
    ranges: [...ranges].sort((first, second) => first.start.localeCompare(second.start)),
  })).sort((first, second) => WEEK.indexOf(first.day) - WEEK.indexOf(second.day));

  if (!availability.length || availability.some(({ ranges }) =>
    !ranges.length || ranges.some(({ start, end }, index) =>
      !start || !end || start >= end || (index > 0 && start < ranges[index - 1].end),
    ),
  )) return null;

  return { slotMinutes: value.slotMinutes, availability };
}

export function ProfessionalHoursFields({ value, onChange }: {
  value: ProfessionalHours;
  onChange: (value: ProfessionalHours) => void;
}) {
  const durationId = useId();
  const changeDay = (day: Day, ranges: Range[]) => {
    const others = value.availability.filter((entry) => entry.day !== day);
    onChange({
      slotMinutes: value.slotMinutes,
      availability: ranges.length ? [...others, { day, ranges }] : others,
    });
  };

  return (
    <div className="ag-hours">
      <div>
        <Label htmlFor={durationId}>Duración del bloque</Label>
        <select id={durationId} value={value.slotMinutes}
          onChange={({ target }) => onChange({ availability: value.availability, slotMinutes: Number(target.value) as Professional["slotMinutes"] })}>
          {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
        </select>
      </div>
      <fieldset className="ag-hours-week">
        <legend>Disponibilidad semanal</legend>
        <p>Agrega varios bloques en un día para dejar espacio entre ellos, por ejemplo para el almuerzo.</p>
        {WEEK.map((day) => {
          const ranges = value.availability.find((entry) => entry.day === day)?.ranges ?? [];
          return (
            <div key={day} className="ag-hours-day">
              <div className="ag-hours-day-heading">
                <strong>{DAYS[day]}</strong>
                <Button type="button" size="sm" variant="ghost" disabled={ranges.length >= 6}
                  onClick={() => changeDay(day, [...ranges, ranges.length ? { start: "", end: "" } : { start: "08:00", end: "17:00" }])}>
                  Añadir bloque<span className="sr-only"> del {DAYS[day].toLowerCase()}</span>
                </Button>
              </div>
              {ranges.length === 0 && <p>Sin atención</p>}
              {ranges.map((range, index) => (
                <div className="ag-hours-range" key={index}>
                  {(["start", "end"] as const).map((edge) => {
                    const label = edge === "start" ? "Inicio" : "Fin";
                    return (
                      <label key={edge}>
                        {label}<span className="sr-only"> del bloque {index + 1} · {DAYS[day]}</span>
                        <input type="time" value={range[edge]} required onChange={({ target }) =>
                          changeDay(day, ranges.map((item, i) => i === index ? { ...item, [edge]: target.value } : item))} />
                      </label>
                    );
                  })}
                  <Button type="button" size="sm" variant="ghost" onClick={() => changeDay(day, ranges.filter((_, i) => i !== index))}>
                    Quitar<span className="sr-only"> bloque {index + 1} del {DAYS[day].toLowerCase()}</span>
                  </Button>
                </div>
              ))}
            </div>
          );
        })}
      </fieldset>
    </div>
  );
}
