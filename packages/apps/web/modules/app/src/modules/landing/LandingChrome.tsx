import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { ArrowRightIcon, ArrowUpRightIcon, Bars3Icon, CheckIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { NectoFooter } from "@/brand/NectoFooter";
import { NectoLogo } from "@/brand/NectoLogo";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { landingNavigation } from "./landingData";
import { HeroPreview } from "./ProductPreview";

const closeModules = [
  { id: "referidos", label: "Referidos" },
  { id: "agendamiento", label: "Agendamiento" },
  { id: "citas", label: "Citas" },
  { id: "turnos", label: "Turnos" },
  { id: "pedidos", label: "Pedidos" },
  { id: "inventario", label: "Inventario" },
] as const;

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setMenuOpen(false);

  function onHeaderKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && menuOpen) {
      closeMenu();
      menuButton.current?.focus();
    }
  }

  return (
    <header className="landing-header" onKeyDown={onHeaderKeyDown}>
      <a className="landing-skip" href="#contenido">Saltar al contenido</a>
      <div className="landing-container landing-header-inner">
        <a className="landing-logo" href="#inicio" aria-label="Necto, inicio" onClick={closeMenu}>
          <span className="landing-logo-mark" aria-hidden="true"><NectoLogo variant="mark" width={19} height={19} /></span>
          <span aria-hidden="true">necto<span>.</span></span>
        </a>
        <button
          ref={menuButton}
          className="landing-menu-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="landing-navigation"
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <XMarkIcon aria-hidden="true" /> : <Bars3Icon aria-hidden="true" />}
        </button>
        <nav className="landing-navigation" data-open={menuOpen} id="landing-navigation" aria-label="Navegación principal">
          <ul>
            {landingNavigation.map(({ label, target }) => (
              <li key={target}><a href={`#${target}`} onClick={closeMenu}>{label}</a></li>
            ))}
          </ul>
          <div className="landing-header-actions">
            <Link className="landing-login" to={ACCESS_ENTRY_PATH} onClick={closeMenu}>Ingresar</Link>
            <a className="landing-cta landing-cta--nav" href="#demo" onClick={closeMenu}>Solicitar demo</a>
          </div>
        </nav>
      </div>
    </header>
  );
}

export function HeroSection() {
  return (
    <section className="landing-hero" id="inicio" aria-labelledby="landing-hero-title" tabIndex={-1}>
      <div className="landing-container landing-hero-inner">
        <div className="landing-hero-copy">
          <p className="landing-hero-pill">Plataforma todo en uno</p>
          <h1 id="landing-hero-title">
            <span>Todo lo que</span>{" "}<span>necesitas para</span>{" "}<span>conectar,</span>{" "}<span>gestionar y crecer</span>
          </h1>
          <p className="landing-hero-description">Centraliza las conversaciones, operaciones y oportunidades de tu negocio en una plataforma creada para avanzar contigo.</p>
          <div className="landing-actions">
            <a className="landing-cta landing-cta--brand" href="#demo">Solicitar una demo <ArrowRightIcon aria-hidden="true" /></a>
            <a className="landing-cta landing-cta--light-outline" href="#necto">Conocer Necto</a>
          </div>
          <p className="landing-hero-note"><span aria-hidden="true"><i /><i /><i /></span>Modular, flexible y listo para crecer contigo</p>
        </div>
        <div className="landing-hero-art"><HeroPreview /></div>
      </div>
    </section>
  );
}

export function ClosingSection() {
  return (
    <section className="landing-closing" aria-labelledby="landing-closing-title">
      <div className="landing-closing-visual" aria-hidden="true">
        <img className="landing-closing-orbits" src="/images/landing/closing/orbitas.svg" width="1432" height="1188" alt="" loading="lazy" />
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
        <p className="landing-eyebrow">El siguiente capítulo empieza aquí</p>
        <h2 id="landing-closing-title">Tu negocio tiene mucho por <em>crecer.</em> <span>¡Hagámoslo posible con Necto!</span></h2>
        <p className="landing-closing-description">Conecta tus procesos, simplifica tu gestión y descubre nuevas oportunidades para crecer.</p>
        <div className="landing-actions">
          <a className="landing-cta landing-cta--warm" href="#demo">Quiero una demo <ArrowUpRightIcon aria-hidden="true" /></a>
          <a className="landing-cta landing-cta--light-outline" href="#modulos">Explorar módulos <ArrowRightIcon aria-hidden="true" /></a>
        </div>
        <p className="landing-closing-note"><CheckIcon aria-hidden="true" />Todo en un solo lugar</p>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return <NectoFooter variant="full" className="landing-footer" showBackToTop={false} />;
}
