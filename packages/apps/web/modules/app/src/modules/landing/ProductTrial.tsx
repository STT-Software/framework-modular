import * as m from "motion/react-m";
import type { Proposal } from "./useProposal";
import { stories } from "./scenes";
import { useRef, useState } from "react";
import {
  ArrowPathIcon, ArrowRightIcon, CheckIcon, ClockIcon, HomeIcon, ShoppingBagIcon, TruckIcon,
} from "@heroicons/react/24/outline";
import { Card } from "@/elements/ui/card";
import { examples, getModule, type ModuleSelection } from "./moduleExamples";
import { landingModules, type LandingModuleId } from "./previewData";
import "./trial.css";

const hasAppointments = landingModules.some(module => module.id === "appointments");
const hours = ["09:00", "10:30", "14:00"];
const supplies = [2, 4, 6];
const stock = 3;

function Choices({ label, values, value, select }: {
  label: string;
  values: readonly string[];
  value: number;
  select: (index: number) => void;
}) {
  return (
    <div className="trial-choices" role="group" aria-label={label}>
      {values.map((text, i) => (
        <button key={text} type="button" onClick={() => select(i)} aria-pressed={i === value}>{text}</button>
      ))}
    </div>
  );
}

function Activity({ selected, done, choice, choose }: {
  selected: LandingModuleId;
  done: boolean;
  choice: number;
  choose: (index: number) => void;
}) {
  switch (selected) {
    case "referrals":
      return (
        <div className="trial-referral">
          <div><span>SM</span>Sofía Mora</div>
          <div className="trial-bridge"><ArrowRightIcon aria-hidden="true" /></div>
          <div><span>AV</span>Ana Violeta</div>
        </div>
      );
    case "scheduling":
      return (
        <>
          <div className="trial-calendar">
            {["Lun", "Mar", "Mié", "Jue", "Vie"].map((day, i) =>
              <span key={day} data-picked={i === 2}>{day}<strong>{i + 12}</strong></span>)}
          </div>
          {done ? <strong className="trial-slot"><ClockIcon aria-hidden="true" /> Miércoles 14 · {hours[choice]}</strong> :
            <Choices label="Horarios disponibles" values={hours} value={choice} select={choose} />}
        </>
      );
    case "appointments":
      return (
        <div className="trial-agenda">
          {["08:30", hours[choice], "14:30"].map((time, i) => (
            <div key={time}>
              <time>{time}</time>
              <strong>{["Julia Paz", "Sofía López", "Andrés Gil"][i]}</strong>
              <span>{i === 1 && !done ? "Pendiente" : <><CheckIcon aria-hidden="true" /> Confirmada</>}</span>
            </div>
          ))}
        </div>
      );
    case "queues":
      return (
        <div className="trial-queue">
          {["A-031", "A-032", "A-033"].map((number, i) => (
            <div key={number}><strong>{number}</strong><span>{i === 0 && done ? "Módulo 2" : "En espera"}</span></div>
          ))}
        </div>
      );
    case "orders":
      return (
        <div className="trial-trip">
          <span className="trial-road"><TruckIcon aria-hidden="true" /></span>
          <div><ShoppingBagIcon aria-hidden="true" />Preparación</div>
          <strong>En camino</strong>
          <div><HomeIcon aria-hidden="true" />Entrega</div>
        </div>
      );
    case "inventory":
      return (
        <>
          <div className="trial-stock">
            <strong>{stock + (done ? supplies[choice] : 0)} unidades</strong>
            <div aria-hidden="true">{Array.from({ length: stock + supplies[2] }, (_, i) =>
              <span key={i} data-filled={i < stock + (done ? supplies[choice] : 0)} style={{ transitionDelay: Math.max(i - stock, 0) * 60 + "ms" }} />)}</div>
          </div>
          {done ? <strong>Entrada de {supplies[choice]} unidades</strong> :
            <Choices label="Unidades recibidas" values={supplies.map(n => "+" + n)} value={choice} select={choose} />}
        </>
      );
  }
}

const records = {
  referrals: "Nueva recomendación",
  scheduling: "Reserva de Sofía López",
  appointments: "Miércoles 14 · Agenda del equipo",
  queues: "Daniel Sol · Atención general",
  orders: "Pedido #1048 · Ana Violeta",
  inventory: "Bolsa Nube · Accesorios",
};

function ExampleWindow({ selected, hour, reserve, onAppointments, proposal }: {
  proposal: Proposal;
  selected: LandingModuleId; hour: number; reserve: (value: number) => void; onAppointments: () => void;
}) {
  const [done, setDone] = useState(false);
  const [choice, choose] = useState(selected === "inventory" ? 1 : hour);
  const story = stories.find(({ id }) => id === selected);
  const { action, result } = examples[selected];
  const { label, icon: Icon } = getModule(selected);

  function run() {
    if (selected === "scheduling") reserve(done ? 1 : choice);
    if (done) choose(1);
    setDone(!done);
  }

  return (
    <Card className="trial-window" aria-label="Simulación con datos de ejemplo">
      <div className="trial-body" data-done={done}>
        <div className="trial-heading">
          <span><Icon aria-hidden="true" /></span>
          <div><h3>{label}</h3><p>{records[selected]}</p></div>
        </div>
        {story && (
          <div className="trial-message">
            <strong>{story.initials}</strong>
            <div><b>{story.customer}</b>{story.question}</div>
          </div>
        )}
        <div className="trial-activity">
          <Activity selected={selected} done={done} choice={choice} choose={choose} />
        </div>
        <div className="trial-status" role="status">
          {done ? <span><CheckIcon aria-hidden="true" />{story?.reply ?? result}{selected === "scheduling" && " " + hours[choice] + "."}</span> :
            <p>{examples[selected].task}</p>}
        </div>
        {done && selected === "scheduling" && hasAppointments && (
          <button type="button" className="landing-cta landing-cta--brand trial-action" onClick={onAppointments}>
            Ver en Citas <ArrowRightIcon aria-hidden="true" />
          </button>
        )}
        <div className="trial-actions">
          <button type="button" className="landing-cta trial-action" data-reset={done} onClick={run}>
            {done ? <>Repetir ejemplo <ArrowPathIcon aria-hidden="true" /></> : <>{action} <ArrowRightIcon aria-hidden="true" /></>}
          </button>
          {done && (
            <a href="#propuesta" className="landing-cta trial-action" onClick={() => proposal.setIncluded(selected, true)}>
              {proposal.selection.includes(selected) ? "Ver mi plan" : `Añadir ${label} a mi plan`} <ArrowRightIcon aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </Card>
  );
}

export function ProductTrial({ selected, select, proposal }: ModuleSelection & { proposal: Proposal }) {
  // Carry a reservation into the appointment list within this local example.
  const stage = useRef<HTMLDivElement>(null);
  const [hour, reserve] = useState(1);
  return (
    <section className="landing-section nx-lab" id="modulos" aria-labelledby="trial-heading" tabIndex={-1}>
      <div className="landing-container trial-layout">
        <header>
          <h2 className="landing-title" id="trial-heading">Prueba los módulos.</h2>
        </header>
        <div className="trial-console">
          <div className="trial-options" role="group" aria-label="Probar un módulo">
            {landingModules.map(({ icon: Icon, id, label }) => (
              <button key={id} type="button" onClick={() => select(id)} aria-pressed={selected === id} aria-controls="trial-stage">
                {selected === id && <m.span className="trial-highlight" layoutId="trial-highlight" transition={{ duration: .26 }} />}
                <Icon aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          <div className="trial-stage" id="trial-stage" ref={stage} role="group" aria-label={getModule(selected).label} tabIndex={-1}>
            <ExampleWindow key={selected} proposal={proposal} selected={selected} hour={hour} reserve={reserve} onAppointments={() => {
              select("appointments");
              stage.current?.focus({ preventScroll: true });
            }} />
          </div>
        </div>
      </div>
    </section>
  );
}
