import { useId } from "react";
import { Link } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Card } from "@/elements/ui/card";
import { HELP_PATH } from "@/modules/help";
import { ThemeIconButton } from "@/shell";
import { PageMeta } from "@/shell/meta";
import "../styles/access-entry.css";

type AccessRole = "owner" | "admin" | "operator";

interface AccessChoice {
  role: AccessRole;
  eyebrow: string;
  title: string;
  description: string;
  capabilities: readonly [string, string, string];
  action: string;
  authHint: string;
  image: string;
  to: string;
}

const BUSINESS_ACCESS_PATH = "/business/access";
const CODE_ACTION_LABEL = "Entrar con código por correo";
const CODE_AUTH_HINT = "Sin contraseña · código OTP";

const CHOICES: readonly AccessChoice[] = [
  {
    role: "owner",
    eyebrow: "Cuenta principal",
    title: "Soy dueño",
    description: "Crea negocios, organiza tu portafolio y controla toda tu cuenta.",
    capabilities: [
      "Crear, editar o pausar negocios en tu workspace",
      "Activar módulos y asignar al administrador",
      "Revisar fichas, accesos y estado general",
    ],
    action: "Entrar con contraseña",
    authHint: "Correo y contraseña de dueño",
    image: "/images/access-entry/role-owner.jpg",
    to: "/super/login",
  },
  {
    role: "admin",
    eyebrow: "Administración",
    title: "Administro un negocio",
    description: "Configura tu espacio, los módulos activos y los permisos del equipo.",
    capabilities: [
      "Ajustar datos, horarios y catálogo del negocio",
      "Invitar operadores y definir permisos por rol",
      "Supervisar módulos y operación en tiempo real",
    ],
    action: CODE_ACTION_LABEL,
    authHint: CODE_AUTH_HINT,
    image: "/images/access-entry/role-admin.jpg",
    to: BUSINESS_ACCESS_PATH,
  },
  {
    role: "operator",
    eyebrow: "Operación diaria",
    title: "Atiendo el día a día",
    description: "Trabaja directamente en las etapas y tareas asignadas por tu negocio.",
    capabilities: [
      "Confirmar, preparar o despachar pedidos y turnos",
      "Atender novedades, entregas y conversaciones",
      "Acceder solo a las pantallas de tu perfil",
    ],
    action: CODE_ACTION_LABEL,
    authHint: CODE_AUTH_HINT,
    image: "/images/access-entry/role-operator.jpg",
    to: BUSINESS_ACCESS_PATH,
  },
];

function CheckMiniIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.2 8.4 6.4 11.6 12.8 4.4"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AccessEntryPage() {
  const id = useId();

  return (
    <div className="access-entry">
      <PageMeta
        title="Entrar a Necto"
        description="Elige cómo entrar a Necto según tu trabajo en el negocio."
      />

      <div className="access-entry-layout">
        <header className="access-entry-masthead">
          <span className="access-entry-logo">
            <NectoLogo width={144} height={21} />
          </span>
          <div className="access-entry-header-actions">
            <Link className="access-entry-header-link" to={HELP_PATH}>
              Centro de ayuda
            </Link>
            <ThemeIconButton className="access-entry-theme-button" />
          </div>
        </header>

        <main className="access-entry-main">
          <section className="access-entry-hero" aria-labelledby={`${id}-title`}>
            <span className="access-entry-eyebrow">Acceso a Necto</span>
            <h1 id={`${id}-title`}>
              ¿Cómo vas a entrar hoy a{" "}
              <span className="access-entry-title-accent">Necto</span>?
            </h1>
            <p>
              Elige el perfil que corresponde a tu rol. Cada entrada te lleva directo al espacio y
              a las herramientas que necesitas.
            </p>
          </section>

          <nav className="access-entry-choices" aria-label="Formas de entrar">
            {CHOICES.map(
              ({ role, eyebrow, title, description, capabilities, action, authHint, image, to }, index) => {
                const choiceId = `${id}-${role}`;
                return (
                  <Link
                    key={role}
                    className="access-entry-choice-link"
                    data-role={role}
                    style={{ ["--ae-delay" as string]: `${70 + index * 75}ms` }}
                    to={to}
                    aria-labelledby={`${choiceId}-title ${choiceId}-action`}
                    aria-describedby={`${choiceId}-description`}
                  >
                    <Card className="access-entry-choice">
                      <div className="access-entry-choice-media">
                        <img
                          src={image}
                          alt=""
                          aria-hidden="true"
                          className="access-entry-choice-image"
                          loading="eager"
                          decoding="async"
                        />
                      </div>

                      <div className="access-entry-choice-body">
                        <span className="access-entry-choice-eyebrow">{eyebrow}</span>
                        <h2 id={`${choiceId}-title`}>{title}</h2>
                        <p id={`${choiceId}-description`} className="access-entry-choice-desc">
                          {description}
                        </p>

                        <ul className="access-entry-choice-list">
                          {capabilities.map((item) => (
                            <li key={item}>
                              <span className="access-entry-choice-check" aria-hidden="true">
                                <CheckMiniIcon />
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="access-entry-choice-footer">
                          <div className="access-entry-choice-cta-copy">
                            <span id={`${choiceId}-action`} className="access-entry-choice-action">
                              {action}
                            </span>
                            <span className="access-entry-choice-hint">{authHint}</span>
                          </div>
                          <span className="access-entry-choice-arrow" aria-hidden="true">
                            <ArrowRightIcon />
                          </span>
                        </div>
                      </div>
                    </Card>
                  </Link>
                );
              },
            )}
          </nav>
        </main>

        <footer className="access-entry-footer">
          <p>
            <strong>¿Eres cliente del negocio?</strong> Escríbele por WhatsApp para continuar tu
            conversación.
          </p>
          <Link className="access-entry-legal-link" to="/legal">
            Centro legal
          </Link>
        </footer>
      </div>
    </div>
  );
}
