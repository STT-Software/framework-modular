import { lazy, Suspense, useEffect, useState } from "react";
import { PageMeta } from "@/shell/meta";
import { HeroSection, LandingHeader } from "./LandingChrome";
import { stories } from "./scenes";
import type { LandingModuleId } from "./previewData";
import "./landing.css";
import "./cinema.css";

const LandingSections = lazy(() => import("./LandingSections"));
const LandingFooter = lazy(() => import("./LandingSections").then(({ LandingFooter }) => ({ default: LandingFooter })));

export default function LandingPage() {
  const [selected, select] = useState<LandingModuleId>("orders");
  const [loadSections, setLoadSections] = useState(() => Boolean(window.location.hash));

  useEffect(() => {
    if (loadSections) return;
    // Give the headline, primary actions and artwork a paint before loading the rest.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setLoadSections(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [loadSections]);

  const placeholder = <div className="landing-sections-placeholder" aria-busy="true" />;
  return (
    <div className="necto-landing">
      <PageMeta
        title="Necto | Pedidos, citas y turnos para tu negocio"
        description="Organiza tu operación, conecta tus módulos y acompaña a tus clientes desde una sola plataforma. Conoce Necto y explora sus módulos."
      />
      <LandingHeader />
      <main id="contenido" tabIndex={-1}>
        <HeroSection onExplore={index => select(stories[index].id)} />
        <Suspense fallback={placeholder}>
          {loadSections ? <LandingSections selected={selected} select={select} /> : placeholder}
        </Suspense>
      </main>
      {loadSections && <Suspense fallback={null}><LandingFooter /></Suspense>}
    </div>
  );
}
