import { ArrowDownIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import { NectoLogo } from "@/brand/NectoLogo";
import { examples, getModule, type ModuleSelection } from "./moduleExamples";
import { useLoopMotion } from "./useLandingMotion";
import type { LandingModuleId } from "./previewData";
import "./ecosystem.css";

// Each path runs from its module to the center of the diagram.
const paths = {
  referrals: "M155 60 H295 C420 60 350 170 500 180",
  queues: "M845 60 H705 C580 60 650 170 500 180",
  orders: "M155 180 H500",
  inventory: "M845 180 H500",
  scheduling: "M155 300 H295 C420 300 350 190 500 180",
  appointments: "M845 300 H705 C580 300 650 190 500 180",
} satisfies Record<LandingModuleId, string>;
const nodes = (Object.keys(paths) as LandingModuleId[]).map(getModule);

export function Ecosystem({ selected, select }: ModuleSelection) {
  const stage = useLoopMotion<HTMLDivElement>(.25);
  const { next, connection } = examples[selected];
  const source = getModule(selected);
  return (
    <section id="necto" className="landing-section nx-network" aria-labelledby="network-title" tabIndex={-1}>
      <div className="landing-container">
        <header>
          <p className="landing-eyebrow">Ecosistema Necto</p>
          <h2 className="landing-title" id="network-title">Seis módulos, un solo negocio.</h2>
          <p>Elige un módulo para ver cómo se complementa con otro en el día a día.</p>
        </header>
        <div ref={stage} className="network-map" role="group" aria-label="Conexiones entre módulos">
          <svg className="network-wires" viewBox="0 0 1000 360" preserveAspectRatio="none" aria-hidden="true">
            {nodes.map(({ id }) => <path key={id} d={paths[id]} />)}
            <g key={selected}>
              {[selected, next].map((id, i) => (
                <g key={id} className={i ? "network-output" : "network-input"}>
                  <path d={paths[id]} pathLength="100" className="network-line" />
                  <path d={paths[id]} pathLength="100" className="network-packet" />
                </g>
              ))}
            </g>
          </svg>
          <div className="network-center" aria-hidden="true">
            <div className="network-orbit" />
            <div key={selected} className="network-mark"><NectoLogo variant="mark" width={72} height={72} /></div>
          </div>
          {nodes.map(({ id, label, icon: Icon }) => (
            <button key={id} className="network-node" type="button" aria-pressed={id === selected}
              data-linked={id === next} aria-controls="network-story" onClick={() => select(id)}>
              <span><Icon aria-hidden="true" /></span>{label}
            </button>
          ))}
        </div>
        <div className="network-caption" id="network-story">
          <div aria-live="polite" aria-atomic="true">
            <div key={selected}>
              <h3>{source.label} <ArrowRightIcon aria-label="y" /> {getModule(next).label}</h3>
              <p>{connection}</p>
            </div>
          </div>
          <a href="#modulos" className="landing-cta landing-cta--brand">Probar {source.label} <ArrowDownIcon aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}
