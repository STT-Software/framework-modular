import type { QueueAutomation } from "../types";
import "./automation-fields.css";

const numbers = [
  ["delaySeconds", "Pausa entre turnos (s)", 120],
  ["recallSeconds", "Espera por llamado (s)", 600],
  ["maxRecalls", "Rellamados máximos", 5],
] as const;
const flags = [
  ["advanceOnNoShow", "Avanzar al marcar «No asistió»"],
  ["callOnArrival", "Llamar al primer cliente que llegue si se vacía la fila"],
  ["playSound", "Sonido de llamados en el tablero"],
] as const;

export function AutomationFields({ value, onChange }: { value: QueueAutomation; onChange: (value: QueueAutomation) => void }) {
  return (
    <details className="nt-auto-fields">
      <summary>Atención automática · {value.delaySeconds || 0} s entre turnos</summary>
      <div>
        {numbers.map(([key, label, max]) => (
          <label key={key}>{label}
            <input type="number" min={0} max={max} step={1} value={Number.isNaN(value[key]) ? "" : value[key]}
              onChange={event => onChange({ ...value, [key]: event.target.valueAsNumber })} />
          </label>
        ))}
      </div>
      <p>Una espera de 0 desactiva los rellamados automáticos. De 5 a 600 segundos, se repite el aviso hasta que confirmes la llegada o se alcance el máximo. Tú decides si marcar la ausencia.</p>
      {flags.map(([key, label]) => (
        <label key={key}><input type="checkbox" checked={value[key]} onChange={e => onChange({ ...value, [key]: e.target.checked })} />{label}</label>
      ))}
    </details>
  );
}
