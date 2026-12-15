import { useEffect } from "react";
import { PageMeta } from "@/shell/meta";
import { ClosingSection, HeroSection, LandingFooter, LandingHeader } from "./LandingChrome";
import { EcosystemSection, OverviewSection, PlatformSection, WhatsAppSection } from "./ProductSections";
import { BenefitsSection, ProcessSection } from "./StorySections";
import PricingSections from "./PricingSections";
import "./landing.css";

export default function LandingPage() {
  useEffect(() => {
    // Initial fragment navigation may run before the lazy page has mounted.
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView();
  }, []);

  return (
    <div className="necto-landing">
      <PageMeta
        title="Necto | Conecta, gestiona y crece"
        description="Organiza tu operación, conecta tus módulos y acompaña a tus clientes desde una sola plataforma. Conoce Necto y explora sus módulos."
      />
      <LandingHeader />
      <main id="contenido" tabIndex={-1}>
        <HeroSection />
        <OverviewSection />
        <EcosystemSection />
        <WhatsAppSection />
        <BenefitsSection />
        <ProcessSection />
        <PlatformSection />
        <PricingSections />
        <ClosingSection />
      </main>
      <LandingFooter />
    </div>
  );
}
