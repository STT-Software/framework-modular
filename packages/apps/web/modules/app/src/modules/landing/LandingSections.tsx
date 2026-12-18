import { useLayoutEffect } from "react";
import { ArrowRightIcon, ArrowUpRightIcon } from "@heroicons/react/24/outline";
import { NectoFooter } from "@/brand/NectoFooter";
import { NectoLogo } from "@/brand/NectoLogo";
import { landingModules } from "./previewData";
import { Ecosystem } from "./Ecosystem";
import type { ModuleSelection } from "./moduleExamples";
import { PlatformSection } from "./ProductSections";
import { ProcessSection } from "./StorySections";
import type { Proposal } from "./useProposal";
import PricingSections from "./PricingSections";
import { ProductTrial } from "./ProductTrial";
import "./closing.css";
import "./editorial.css";

export default function LandingSections({ proposal, ...selection }: ModuleSelection & { proposal: Proposal }) {
  useLayoutEffect(() => {
    // A direct fragment or early click can precede the deferred sections.
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <>
      <div className="landing-showcase">
        <ProductTrial {...selection} proposal={proposal} />
        <Ecosystem {...selection} />
      </div>
      <div id="beneficios"><PlatformSection /></div>
      <ProcessSection />
      <PricingSections proposal={proposal} />
      <ClosingSection proposal={proposal} />
    </>
  );
}

function ClosingSection({ proposal }: { proposal: Proposal }) {
  const chosen = landingModules.filter(({ id }) => proposal.selection.includes(id));
  const hasSelection = chosen.length > 0;

  return (
    <section id="cierre" className="landing-closing" aria-labelledby="landing-closing-title">
      <div className="landing-closing-visual" aria-hidden="true" />
      <div className="landing-container landing-closing-inner">
        <span className="landing-closing-mark" aria-hidden="true"><NectoLogo variant="mark" width={56} height={56} /></span>
        <h2 id="landing-closing-title">¿Lo vemos <em>en acción?</em></h2>
        {hasSelection && (
          <ul className="landing-closing-choices" aria-label="Módulos elegidos">
            {chosen.map(({ id, label, icon: Icon }) => (
              <li key={id}><Icon aria-hidden="true" />{label}</li>
            ))}
          </ul>
        )}
        <div className="landing-actions">
          <a className="landing-cta landing-cta--warm" href="#propuesta">
            {hasSelection ? "Revisar mi plan" : "Elegir mis módulos"} <ArrowRightIcon aria-hidden="true" />
          </a>
          <a className="landing-cta landing-cta--light-outline" href="#demo">Quiero una demo <ArrowUpRightIcon aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return <NectoFooter variant="full" className="landing-footer" />;
}
