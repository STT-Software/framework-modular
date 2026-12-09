import { useId } from "react";
import { Link } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Card } from "@/elements/ui/card";
import { HELP_PATH } from "@/modules/help";
import { ThemeIconButton } from "@/shell";
import { PageMeta } from "@/shell/meta";
import "../styles/access-entry.css";

const roleIcons = {
  owner: <>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </>,
  admin: <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M8 9h8m-8 6h8" />
  </>,
  operator: <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9h18m-13 5h3" />
  </>,
};

const businessAccess = "/business/access";
const codeAction = "Entrar con código por correo";

const choices = [
  {
    role: "owner",
    title: "Soy dueño",
    description: "Gestiono los negocios que creé con mi cuenta de Necto.",
    action: "Entrar con contraseña",
    to: "/super/login",
  },
  {
    role: "admin",
    title: "Administro un negocio",
    description: "Configuro el espacio, los módulos y los accesos del equipo.",
    action: codeAction,
    to: businessAccess,
  },
  {
    role: "operator",
    title: "Atiendo el día a día",
    description: "Trabajo en las tareas que el negocio me asignó.",
    action: codeAction,
    to: businessAccess,
  },
] as const;

const tracks = [
  { role: "owner", y: 3, path: "M38 17H96C149 17 163 41 206 45" },
  { role: "admin", y: 38, path: "M38 52H206" },
  { role: "operator", y: 73, path: "M38 87H96C149 87 163 63 206 59" },
] as const;

function AccessIllustration() {
  const id = useId();
  return (
    <svg className="access-entry-motion-art" viewBox="0 0 280 104" width="280" height="104" aria-hidden="true">
      <defs>
        {tracks.map(({ role, path }) => <path key={role} id={`${id}-${role}`} pathLength="100" d={path} />)}
      </defs>
      <circle className="access-entry-motion-orbit" cx="230" cy="52" r="40" strokeDasharray="2 4" />
      <circle className="access-entry-motion-orbit" cx="230" cy="52" r="34" />
      {tracks.map(({ role, y }) => {
        const href = `#${id}-${role}`;
        return (
          <g className="access-entry-motion-route" data-role={role} key={role}>
            <use className="access-entry-motion-track" href={href} />
            <use className="access-entry-motion-signal" href={href} />
            <use className="access-entry-motion-response" href={href} />
            <g className="access-entry-motion-node">
              <rect className="access-entry-motion-node-tile" x="6" y={y} width="28" height="28" rx="8" />
              <svg x="13" y={y + 7} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                {roleIcons[role]}
              </svg>
            </g>
          </g>
        );
      })}
      <g className="access-entry-motion-core">
        <rect x="206" y="28" width="48" height="48" rx="14" />
        <g transform="translate(219 41)">
          <NectoLogo variant="mark" width={23} height={23} />
        </g>
      </g>
      <path className="access-entry-motion-spark" d="M265 19l1.3 3.7L270 24l-3.7 1.3L265 29l-1.3-3.7L260 24l3.7-1.3z" />
    </svg>
  );
}

export default function AccessEntryPage() {
  const id = useId();

  return (
    <div className="access-entry">
      <PageMeta title="Entrar a Necto" description="Elige cómo entrar a Necto según tu trabajo en el negocio." />
      <div className="access-entry-layout">
        <header className="access-entry-masthead">
          <span className="access-entry-logo"><NectoLogo width={161} height={23} /></span>
          <div className="access-entry-header-actions">
            <Link className="access-entry-header-link" to={HELP_PATH}>Centro de ayuda</Link>
            <ThemeIconButton className="access-entry-theme-button" />
          </div>
        </header>

        <main>
          <section className="access-entry-introduction" aria-labelledby={`${id}-title`}>
            <h1 id={`${id}-title`}>
              <span className="access-entry-title-line">Elige cómo</span>{" "}
              <span className="access-entry-title-line">trabajas en <span className="access-entry-title-accent">Necto</span></span>
            </h1>
            <div className="access-entry-intro-aside">
              <AccessIllustration />
              <p>Selecciona lo que vienes a hacer. Tu cuenta determina a qué negocios y funciones puedes acceder.</p>
            </div>
          </section>

          <nav className="access-entry-choices" aria-label="Formas de entrar">
            {choices.map(({ role, title, description, action, to }) => {
              const choiceId = `${id}-${role}`;
              return (
                <Link
                  key={role}
                  className="access-entry-choice-link"
                  data-role={role}
                  to={to}
                  aria-labelledby={`${choiceId}-title ${choiceId}-action`}
                  aria-describedby={`${choiceId}-description`}
                >
                  <Card className="access-entry-choice">
                    <span className="access-entry-choice-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        {roleIcons[role]}
                      </svg>
                    </span>
                    <h2 id={`${choiceId}-title`}>{title}</h2>
                    <p id={`${choiceId}-description`}>{description}</p>
                    <span className="access-entry-choice-action">
                      <span id={`${choiceId}-action`}>{action}</span>
                      <span className="access-entry-choice-arrow-button inline-flex items-center justify-center rounded-lg" aria-hidden="true">
                        <svg className="access-entry-choice-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 12h15m-5-5 5 5-5 5" />
                        </svg>
                      </span>
                    </span>
                  </Card>
                </Link>
              );
            })}
          </nav>
        </main>

        <footer className="access-entry-footer">
          <p><strong>¿Eres cliente del negocio?</strong> Escríbele por WhatsApp para continuar tu conversación.</p>
          <Link className="access-entry-legal-link" to="/legal">Centro legal</Link>
        </footer>
      </div>
    </div>
  );
}
