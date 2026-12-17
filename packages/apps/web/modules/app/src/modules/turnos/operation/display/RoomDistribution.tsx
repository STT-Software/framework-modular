import { ComputerDesktopIcon, RectangleStackIcon, EyeIcon } from "@heroicons/react/24/outline";
import { QueueDot } from "@/modules/business-dashboard/public";
import type { RoomScreenSettings } from "../../types";
import type { QueueInfo } from "../stores/operation.store";
import { RoomLink } from "./RoomLink";
import "./room-settings.css";

type Mode = RoomScreenSettings["mode"];

const modes = [
  { id: "shared", label: "Pantalla compartida", detail: "Todas las filas elegidas en una pestaña.", Icon: ComputerDesktopIcon },
  { id: "per-queue", label: "Una por fila", detail: "Una pestaña independiente para cada fila.", Icon: RectangleStackIcon },
] as const;

interface DistributionProps {
  queues: QueueInfo[];
  mode: Mode;
  onMode: (mode: Mode) => void;
  queueIds: string[];
  onSelection: (ids: string[]) => void;
}

export function RoomDistribution({ queues, mode, onMode, queueIds, onSelection }: DistributionProps) {
  return (
    <div className="nt-distribution">
      <fieldset>
        <legend>¿Cómo quieres mostrar los turnos?</legend>
        <div className="nd-queue-picker">
          {modes.map(({ id, label, detail, Icon }) => (
            <label key={id} className="nd-queue-choice">
              <input type="radio" name="room-mode" checked={mode === id} value={id} onChange={() => onMode(id)} />
              <strong>
                <Icon aria-hidden="true" />
                {label}
              </strong>
              <small>{detail}</small>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{mode === "shared" ? "Filas de la pantalla" : "Filas con pantalla propia"}</legend>
        <div className="nd-check-list">
          {queues.map(({ id, color, name }) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={queueIds.includes(id)}
                onChange={(event) => onSelection(event.target.checked ? [...queueIds, id] : queueIds.filter((key) => key !== id))}
              />
              <QueueDot color={color} />
              <span>{name}</span>
            </label>
          ))}
        </div>
        {!queues.length && <p className="nd-muted">Crea una fila en Turnos para asignarle una pantalla.</p>}
      </fieldset>
    </div>
  );
}

interface ScreensProps {
  businessId: string;
  queues: QueueInfo[];
  enabled: boolean;
  activeId?: string;
  onPreview: (queueId: string) => void;
}

export function IndependentScreens({ businessId, queues, enabled, activeId, onPreview }: ScreensProps) {
  return (
    <section className="nt-monitors" aria-label="Pantallas por fila">
      {queues.map((queue) => (
        <div className="nd-card" key={queue.id}>
          <button
            type="button"
            aria-pressed={activeId === queue.id}
            onClick={() => onPreview(queue.id)}
            aria-label={`Vista previa de ${queue.name}`}
          >
            <QueueDot color={queue.color} />
            <span>
              <strong>{queue.name}</strong>
              <small>
                <EyeIcon aria-hidden="true" />
                {activeId === queue.id ? "En vista previa" : "Ver vista previa"}
              </small>
            </span>
          </button>
          {enabled && <RoomLink businessId={businessId} queue={queue} secondary />}
        </div>
      ))}
    </section>
  );
}
