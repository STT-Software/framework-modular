import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import ArrowRightIcon from "@heroicons/react/24/outline/ArrowRightIcon";
import Bars3Icon from "@heroicons/react/24/outline/Bars3Icon";
import XMarkIcon from "@heroicons/react/24/outline/XMarkIcon";
import { NectoLogo } from "@/brand/NectoLogo";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { landingNavigation } from "./navigation";
import { ArrowUpRightIcon, PauseIcon, PlayIcon } from "@heroicons/react/24/outline";
import { MotionStudio } from "./MotionStudio";
import { scenes, type Scene } from "./scenes";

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
          <NectoLogo width={161} height={23} />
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
            <a className="landing-cta landing-cta--nav" href="#demo" onClick={closeMenu}>Solicitar demo <ArrowUpRightIcon aria-hidden="true" /></a>
          </div>
        </nav>
      </div>
    </header>
  );
}

export function HeroSection({ scene, select }: { scene: Scene; select: (scene: Scene) => void }) {
  const [paused, setPaused] = useState(false);

  return (
    <section className="landing-hero" id="inicio" data-scene={scene.id} aria-labelledby="landing-hero-title" tabIndex={-1}>
      <div className="landing-hero-inner landing-container">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span aria-hidden="true" />Gestión para negocios</p>
          <div aria-live="polite" aria-atomic="true">
            <div key={scene.id} className="scene-copy">
              <h1 id="landing-hero-title">{scene.title} <em>{scene.accent}</em></h1>
              <p className="landing-hero-description">{scene.description}</p>
            </div>
          </div>
          <div className="landing-actions">
            <a className="landing-cta landing-cta--brand" href="#necto">Ver en acción <ArrowRightIcon aria-hidden="true" /></a>
            <a className="landing-cta landing-cta--outline" href="#demo">Solicitar una demo</a>
          </div>
        </div>
        <div className="scene-stage">
          <MotionStudio key={scene.id} paused={paused} scene={scene} />
          <div className="scene-controls">
            <div className="scene-options" role="group" aria-label="Explorar soluciones">
              {scenes.map(item =>
                <button key={item.id} type="button" onClick={() => select(item)} aria-pressed={scene.id === item.id}>
                  {item.label}
                </button>)}
            </div>
            <button type="button" className="scene-motion" onClick={() => setPaused(!paused)}
              aria-label={paused ? "Reanudar animación" : "Pausar animación"}>
              {paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
