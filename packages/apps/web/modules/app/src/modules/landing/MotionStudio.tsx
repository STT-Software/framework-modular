import { useState, type PointerEvent } from "react";
import { Calendar, Hub, Materials, Message, Package, Pedestal, Ticket } from "./HubArtwork";
import type { Scene } from "./scenes";
import { useLoopMotion } from "./useLandingMotion";
import "./motion.css";

const routes = [
  { id: "orders", x: 130, y: 497, Icon: Package, path: "M410 354 288 424 Q267 436 237 436H215Q130 436 130 497",
    request: "¿Ya salió mi pedido?", result: "Pedido #1048 en camino" },
  { id: "scheduling", x: 690, y: 186, Icon: Calendar, path: "M410 354 532 284 Q553 272 583 272H605Q690 272 690 186",
    request: "¿Hay cita el miércoles?", result: "Cita reservada · 10:30" },
  { id: "queues", x: 690, y: 497, Icon: Ticket, path: "M410 354 532 424 Q553 436 583 436H605Q690 436 690 497",
    request: "¿Qué turno sigue?", result: "Turno A-031 en atención" },
] as const;

function Trace({ path, incoming = false, active }: { path: string; incoming?: boolean; active: boolean }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={path} stroke="#fff" strokeWidth="11" />
      <path d={path} stroke="#d4d7ff" strokeWidth="5" />
      <g opacity={active ? 1 : 0} className={incoming ? "nx-in" : "nx-out"}>
        <path d={path} pathLength="100" strokeWidth="5" className="nx-line" />
        <path d={path} pathLength="100" strokeWidth="12" className="nx-signal" />
      </g>
    </g>
  );
}

function tilt(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const stage = event.currentTarget;
  const bounds = stage.getBoundingClientRect();
  stage.style.setProperty("--yaw", ((event.clientX - bounds.left) / bounds.width - .5) * 16 + "deg");
  stage.style.setProperty("--pitch", (.5 - (event.clientY - bounds.top) / bounds.height) * 14 + "deg");
}

export function MotionStudio({ scene, paused }: { scene: Scene; paused: boolean }) {
  // A new selection made while paused should show the completed static scene.
  const [started, setStarted] = useState(!paused);
  const stage = useLoopMotion<HTMLDivElement>(.1, !started && paused);
  const [index, setIndex] = useState(0);
  const current = routes.find(route => route.id === scene.id) ?? routes[index];

  return (
    <div ref={stage} className="nx-studio" data-paused={paused} aria-hidden="true"
      onPointerMove={paused ? undefined : tilt} onPointerLeave={({ currentTarget }) => {
        currentTarget.style.removeProperty("--yaw");
        currentTarget.style.removeProperty("--pitch");
      }}>
      <div className="nx-perspective">
        <svg viewBox="0 0 820 645" className="nx-machine">
          <Materials />
          <g transform="translate(410 354)" fill="none" stroke="#9999ec" strokeWidth="1.5" opacity=".45">
            <use href="#nx-face" transform="scale(1.88)" strokeDasharray="4 5" />
            <use href="#nx-face" transform="scale(2.56)" opacity=".5" />
            <use href="#nx-face" className="nx-wave" />
          </g>
          <Trace active incoming path="M130 186Q130 272 215 272H237Q267 272 288 284L410 354" />
          {routes.map(route => <Trace key={route.id} active={route === current} path={route.path} />)}
          <Hub />
          <g className="nx-node" transform="translate(130 186)">
            <Pedestal />
            <g className="nx-source"><Message /></g>
          </g>
          {routes.map(({ id, x, y, Icon }) => (
            <g className="nx-node" key={id} transform={`translate(${x} ${y})`}>
              {current.id === id && <ellipse className="nx-ripple" cy="14" rx="92" ry="51" />}
              <Pedestal />
              <g className={current.id === id ? "nx-target" : "nx-float"}><Icon /></g>
            </g>
          ))}
        </svg>
        <div className="nx-question" onAnimationStart={started ? undefined : () => setStarted(true)}>{current.request}</div>
        <div className="nx-reply" onAnimationIteration={event => {
          if (event.target === event.currentTarget && scene.id === "dashboard") setIndex(i => (i + 1) % routes.length);
        }}>
          <svg viewBox="0 0 32 32" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="16" cy="16" r="14" fill="#08ac82" />
            <path d="m9 16 5 5 9-10" stroke="white" pathLength="1" />
          </svg>
          {current.result}
        </div>
      </div>
    </div>
  );
}
