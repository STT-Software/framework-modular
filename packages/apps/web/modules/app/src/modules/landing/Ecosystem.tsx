import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon } from "@heroicons/react/24/outline";
import { examples, getModule, type ModuleSelection } from "./moduleExamples";
import { landingModules, type LandingModuleId } from "./previewData";
import { useLoopMotion } from "./useLandingMotion";
import "./ecosystem.css";

function ModuleArt({ id }: { id: LandingModuleId }) {
  return (
    <div className="network-item">
      <svg viewBox="-88 -146 176 176" aria-hidden="true">
        <use href={`#nx-art-${id}`} />
      </svg>
      {getModule(id).label}
    </div>
  );
}

export function Ecosystem({ selected, select }: ModuleSelection) {
  const stage = useLoopMotion<HTMLDivElement>(.3);
  const { next, headline, connection } = examples[selected];
  const index = landingModules.findIndex(item => item.id === selected);

  function move(by: number) {
    const count = landingModules.length;
    select(landingModules[(index + by + count) % count].id);
  }

  return (
    <section id="necto" className="nx-network" aria-label="Ejemplos de conexión entre módulos" tabIndex={-1}>
      <div className="landing-container network-layout" ref={stage}>
        <div className="network-copy" aria-live="polite" aria-atomic="true">
          <h2 className="landing-title">{headline}</h2>
          <p>{connection}</p>
        </div>
        <div className="network-pair" key={selected}>
          <ModuleArt id={selected} />
          <span className="network-link" aria-hidden="true" />
          <ModuleArt id={next} />
        </div>
        <div className="network-actions">
          <button type="button" onClick={() => move(-1)} aria-label="Ejemplo anterior"><ArrowLeftIcon aria-hidden="true" /></button>
          <button type="button" onClick={() => move(1)} aria-label="Ejemplo siguiente"><ArrowRightIcon aria-hidden="true" /></button>
          <a href="#modulos">Probar {getModule(selected).label} <ArrowUpRightIcon aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}
