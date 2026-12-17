import { useLayoutEffect } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, CheckIcon } from "@heroicons/react/24/outline";
import { NectoFooter } from "@/brand/NectoFooter";
import { useLoopMotion } from "./useLandingMotion";
import { Ecosystem } from "./Ecosystem";
import type { ModuleSelection } from "./moduleExamples";
import { PlatformSection } from "./ProductSections";
import { BenefitsSection, ProcessSection } from "./StorySections";
import PricingSections from "./PricingSections";
import { ProductTrial } from "./ProductTrial";
import "./closing.css";
import "./editorial.css";

export default function LandingSections(selection: ModuleSelection) {
  useLayoutEffect(() => {
    // A direct fragment or early click can precede the deferred sections.
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <>
      <Ecosystem {...selection} />
      <ProductTrial {...selection} />
      <BenefitsSection />
      <ProcessSection />
      <PlatformSection />
      <PricingSections />
      <ClosingSection />
    </>
  );
}

const closeModules = [
  { id: "referidos", label: "Referidos" },
  { id: "agendamiento", label: "Agendamiento" },
  { id: "citas", label: "Citas" },
  { id: "turnos", label: "Turnos" },
  { id: "pedidos", label: "Pedidos" },
  { id: "inventario", label: "Inventario" },
] as const;

function ClosingSection() {
  const scene = useLoopMotion<HTMLDivElement>(.05);

  return (
    <section id="cierre" className="landing-closing" aria-labelledby="landing-closing-title">
      <div ref={scene} className="landing-closing-visual" aria-hidden="true">
        <img className="landing-closing-orbits" src="/images/landing/closing/orbitas.svg" width="1432" height="1188" alt="" loading="lazy" />
        <span className="landing-closing-reflection" />
        {closeModules.map(({ id, label }) => (
          <div className={`landing-closing-card landing-closing-card--${id}`} key={id}>
            <span><img src={`/images/landing/closing/${id}.svg`} width="21" height="21" alt="" loading="lazy" /></span>
            {label}
            <ArrowUpRightIcon />
          </div>
        ))}
        <div className="landing-closing-card landing-closing-card--activity">
          <div><img src="/images/landing/closing/actividad.svg" width="20" height="20" alt="" loading="lazy" />Actividad</div>
          <div className="landing-closing-bars"><i /><i /><i /><i /><i /><i /></div>
        </div>
        <div className="landing-closing-card landing-closing-card--whatsapp">
          <span><img src="/images/landing/closing/whatsapp.svg" width="21" height="21" alt="" loading="lazy" /></span>
          <div><strong>WhatsApp</strong><small>Conversaciones conectadas</small></div>
        </div>
      </div>
      <div className="landing-container landing-closing-inner">
        <p className="landing-eyebrow">Demo de Necto</p>
        <h2 id="landing-closing-title">¿Lo vemos <em>en acción?</em></h2>
        <p className="landing-closing-description">Cuéntanos cómo atiendes a tus clientes y qué proceso te gustaría explorar en la demo.</p>
        <div className="landing-actions">
          <a className="landing-cta landing-cta--warm" href="#demo">Quiero una demo <ArrowUpRightIcon aria-hidden="true" /></a>
          <a className="landing-cta landing-cta--light-outline" href="#modulos">Explorar módulos <ArrowRightIcon aria-hidden="true" /></a>
        </div>
        <p className="landing-closing-note"><CheckIcon aria-hidden="true" />Revisa tu solicitud antes de enviarla</p>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return <NectoFooter variant="full" className="landing-footer" />;
}
