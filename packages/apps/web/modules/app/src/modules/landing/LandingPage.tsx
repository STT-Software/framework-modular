import Lenis from "lenis";
import { LazyMotion, MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { PageMeta } from "@/shell/meta";
import { HeroSection, LandingHeader } from "./LandingChrome";
import { useProposal } from "./useProposal";
import type { LandingModuleId } from "./previewData";
import "./landing.css";
import "./cinema.css";

const loadMotion = () => import("./motionFeatures").then(module => module.default);
const LandingSections = lazy(() => import("./LandingSections"));
const LandingFooter = lazy(() => import("./LandingSections").then(({ LandingFooter }) => ({ default: LandingFooter })));

export default function LandingPage() {
  const landing = useRef<HTMLDivElement>(null);
  const proposal = useProposal();
  const [selected, select] = useState<LandingModuleId>("orders");
  const [loadSections, setLoadSections] = useState(() => Boolean(window.location.hash));

  useEffect(() => {
    const page = landing.current;
    if (!page) return;

    // Interpolate wheel steps only inside the landing. Keep native touch and anchor navigation.
    const scroll = new Lenis({
      eventsTarget: page,
      autoRaf: true,
      lerp: .17,
      allowNestedScroll: true,
      respectReducedMotion: true,
    });
    const stopDrift = () => scroll.reset();
    page.addEventListener("pointerdown", stopDrift);
    window.addEventListener("keydown", stopDrift);
    window.addEventListener("hashchange", stopDrift);
    return () => {
      page.removeEventListener("pointerdown", stopDrift);
      window.removeEventListener("keydown", stopDrift);
      window.removeEventListener("hashchange", stopDrift);
      scroll.destroy();
    };
  }, []);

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
    <LazyMotion features={loadMotion}>
      <MotionConfig reducedMotion="user">
        <div ref={landing} className="necto-landing">
          <PageMeta
            title="Necto | Arma tu negocio a tu medida"
            description="Elige solo los módulos que necesita tu negocio. Prueba cada herramienta de Necto y arma tu propio plan."
          />
          <LandingHeader />
          <main id="contenido" tabIndex={-1}>
            <HeroSection proposal={proposal} select={select} />
            <Suspense fallback={placeholder}>
              {loadSections ? <LandingSections selected={selected} select={select} proposal={proposal} /> : placeholder}
            </Suspense>
          </main>
          {loadSections && <Suspense fallback={null}><LandingFooter /></Suspense>}
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
