import { lazy, Suspense, useEffect, useState } from "react";
import { PageMeta } from "@/shell/meta";
import { HeroSection, LandingHeader } from "./LandingChrome";
import "./landing.css";

const LandingSections = lazy(() => import("./LandingSections"));
const LandingFooter = lazy(() => import("./LandingSections").then(({ LandingFooter }) => ({ default: LandingFooter })));

export default function LandingPage() {
  const [loadSections, setLoadSections] = useState(() => Boolean(window.location.hash));

  useEffect(() => {
    if (loadSections) return;
    // Give the headline, primary actions and dashboard a paint before loading the rest.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setLoadSections(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [loadSections]);

  const placeholder = <div className="landing-sections-placeholder" aria-busy="true" />;
  return (
    <div className="necto-landing">
      <PageMeta
        title="Necto | Conecta, gestiona y crece"
        description="Organiza tu operación, conecta tus módulos y acompaña a tus clientes desde una sola plataforma. Conoce Necto y explora sus módulos."
      />
      <LandingHeader />
      <main id="contenido" tabIndex={-1}>
        <HeroSection />
        <Suspense fallback={placeholder}>
          {loadSections ? <LandingSections /> : placeholder}
        </Suspense>
      </main>
      {loadSections && <Suspense fallback={null}><LandingFooter /></Suspense>}
    </div>
  );
}
