import type { CSSProperties, PointerEvent } from "react";
import { ArrowRightIcon, CheckIcon, PlusIcon } from "@heroicons/react/24/outline";
import { Appointment, Calendar, Hub, Inventory, Materials, Package, Pedestal, Referrals, Ticket } from "./HubArtwork";
import { getModule, type ModuleSelection } from "./moduleExamples";
import { landingModules, type LandingModuleId } from "./previewData";
import type { Proposal } from "./useProposal";
import "./motion.css";

const artwork = [
  { id: "orders", x: 187, y: 152, Art: Package },
  { id: "scheduling", x: 633, y: 152, Art: Calendar },
  { id: "referrals", x: 102, y: 364, Art: Referrals },
  { id: "appointments", x: 718, y: 364, Art: Appointment },
  { id: "inventory", x: 187, y: 576, Art: Inventory },
  { id: "queues", x: 633, y: 576, Art: Ticket },
] as const;
const pieces = artwork.filter(piece => landingModules.some(module => module.id === piece.id));

// Bend the traces around the lid so that the signal stays visible as the hub opens.
function connectionPath(x: number, y: number) {
  const edge = x < 410 ? 150 : 670;
  return `M${x} ${y} C${edge} ${y} ${edge} 390 410 390`;
}

function tilt(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const stage = event.currentTarget;
  const bounds = stage.getBoundingClientRect();
  const pivot = stage.querySelector<HTMLElement>(".nx-pivot");
  if (!pivot) return;
  pivot.style.setProperty("--yaw", ((event.clientX - bounds.left) / bounds.width - .5) * 9 + "deg");
  pivot.style.setProperty("--pitch", (.5 - (event.clientY - bounds.top) / bounds.height) * 8 + "deg");
}

export function MotionStudio({ proposal, select }: Pick<ModuleSelection, "select"> & { proposal: Proposal }) {
  const { selection, setIncluded } = proposal;
  const count = selection.length;

  function toggle(id: LandingModuleId) {
    const adding = !selection.includes(id);
    setIncluded(id, adding);
    if (adding) select(id);
  }

  return (
    <div className="nx-studio">
      <div className="nx-stage" data-pair={pieces.length === 2} role="group" aria-label="Elige módulos para tu plan"
        onPointerMove={tilt} onPointerLeave={({ currentTarget }) => {
          const pivot = currentTarget.querySelector<HTMLElement>(".nx-pivot");
          pivot?.style.removeProperty("--yaw");
          pivot?.style.removeProperty("--pitch");
        }}>
        <div className="nx-halo" aria-hidden="true" />
        <svg viewBox="0 0 820 700" className="nx-machine" aria-hidden="true">
          <Materials />
          <g fill="none" strokeLinecap="round">
            {pieces.map(({ id, x, y }) => {
              const included = selection.includes(id);
              const example = !count && (id === "queues" || id === "orders");
              if (!included && !example) return null;

              const path = connectionPath(x, y);
              return (
                <g key={id} className={example ? "nx-example" : "nx-beam"} data-outbound={example && id === "orders"}>
                  <path d={path} stroke={example ? "#8df0ff" : "#ff4a1c"} strokeWidth="16" opacity=".24" />
                  <path d={path} stroke={example ? "#8df0ff" : "#ff4a1c"} strokeWidth="5" />
                  <path className="nx-pulse" d={path} pathLength="100" stroke="white" strokeWidth="7" />
                </g>
              );
            })}
          </g>
          <ellipse cx="410" cy="444" rx="235" ry="129" fill="url(#nx-shadow)" />
        </svg>
        <Hub />
        {pieces.map(({ id, x, y, Art }, index) => {
          const included = selection.includes(id);
          const { label } = getModule(id);
          const Symbol = included ? CheckIcon : PlusIcon;
          return (
            <button key={id} type="button" className="nx-piece" aria-pressed={included}
              aria-label={`${included ? "Quitar" : "Añadir"} ${label} ${included ? "de mi plan" : "a mi plan"}`}
              onClick={() => toggle(id)}
              style={{ left: x / 820 * 100 + "%", top: y / 700 * 100 + "%", "--order": index } as CSSProperties}>
              <svg viewBox="-110 -140 220 208" aria-hidden="true">
                <Pedestal />
                <g className="nx-object"><g id={`nx-art-${id}`}><Art /></g></g>
              </svg>
              <span><Symbol aria-hidden="true" />{label}</span>
            </button>
          );
        })}
      </div>
      <div className="nx-summary" data-empty={count === 0}>
        <span role="status">
          {count === 0 ? (
            <span aria-hidden="true">Ejemplo · Turnos + Pedidos</span>
          ) : count === 1 ? "1 módulo elegido" : `${count} módulos elegidos`}
        </span>
        {count > 0 && <a href="#propuesta">Ver mi plan <ArrowRightIcon aria-hidden="true" /></a>}
      </div>
    </div>
  );
}
