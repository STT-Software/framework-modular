import "../styles/onboarding.css";
import "../styles/profile-setup.css";
import type { ReactNode } from "react";
import { PageMeta } from "@/shell/meta";
import { NectoLogo } from "@/brand/NectoLogo";
import { ThemeIconButton } from "@/shell";

interface ProfileSetupLayoutProps {
  title: string;
  headingId: string;
  art: ReactNode;
  caption: string;
  children: ReactNode;
}

export function ProfileSetupLayout({ title, headingId, art, caption, children }: ProfileSetupLayoutProps) {
  return (
    <main className="ob-setup">
      <PageMeta title={title} />
      <header className="ob-setup-header">
        <div className="ob-setup-logo">
          <NectoLogo width={161} height={23} />
        </div>
        <ThemeIconButton className="ob-setup-theme" />
      </header>
      <div className="ob-setup-body">
        <section className="ob-setup-panel" aria-labelledby={headingId}>
          {children}
        </section>
        <aside className="ob-setup-aside" aria-hidden="true">
          <div className="ob-setup-art">{art}</div>
          <p className="ob-setup-art-caption">{caption}</p>
        </aside>
      </div>
      <footer className="ob-setup-footer">Conecta. Comparte. Crece.</footer>
    </main>
  );
}
