import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import ArrowRightIcon from "@heroicons/react/24/outline/ArrowRightIcon";
import Bars3Icon from "@heroicons/react/24/outline/Bars3Icon";
import XMarkIcon from "@heroicons/react/24/outline/XMarkIcon";
import { NectoLogo } from "@/brand/NectoLogo";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { landingNavigation } from "./navigation";
import { HeroPreview } from "./HeroPreview";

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
