import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import ArrowRightIcon from "@heroicons/react/24/outline/ArrowRightIcon";
import Bars3Icon from "@heroicons/react/24/outline/Bars3Icon";
import XMarkIcon from "@heroicons/react/24/outline/XMarkIcon";
import { NectoLogo } from "@/brand/NectoLogo";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { landingNavigation } from "./navigation";
import { ArrowUpRightIcon } from "@heroicons/react/24/outline";
import type { Proposal } from "./useProposal";
import type { ModuleSelection } from "./moduleExamples";
import { MotionStudio } from "./MotionStudio";

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    let frame = 0;
    const locate = () => {
      frame = 0;
      const threshold = Math.min(innerHeight * .35, 280);
      const current = landingNavigation.find(({ target }) => {
        const box = document.getElementById(target)?.getBoundingClientRect();
        return box && box.top <= threshold && box.bottom > threshold;
      });
      setActive(current?.target ?? "");
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(locate); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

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
          onClick={(event) => {
            // Pointer activation can leave keyboard focus outside the header in WebKit.
            event.currentTarget.focus({ preventScroll: true });
            setMenuOpen(!menuOpen);
          }}
        >
          {menuOpen ? <XMarkIcon aria-hidden="true" /> : <Bars3Icon aria-hidden="true" />}
        </button>
        <nav className="landing-navigation" data-open={menuOpen} id="landing-navigation" aria-label="Navegación principal">
          <ul>
            {landingNavigation.map(({ label, target }) => (
              <li key={target}><a href={`#${target}`} aria-current={active === target ? "location" : undefined} onClick={closeMenu}>{label}</a></li>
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

export function HeroSection({ proposal, select }: Pick<ModuleSelection, "select"> & { proposal: Proposal }) {
  return (
    <section className="landing-hero" id="inicio" aria-labelledby="landing-hero-title" tabIndex={-1}>
      <div className="landing-camera">
        <div className="landing-night" aria-hidden="true" />
        <div className="landing-silk" aria-hidden="true" />
        <div className="landing-hero-inner landing-container">
          <div className="landing-hero-copy">
            <div className="scene-copy">
              <h1 id="landing-hero-title">Arma tu negocio <em>a tu medida<span>.</span>
                <svg viewBox="0 0 415 23" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength="1" d="M4 19C93 4 279 -4 410 15C301 6 172 6 97 15" />
                </svg>
              </em></h1>
              <p className="landing-hero-description">Organiza los turnos de atención y gestiona tus pedidos. Elige un módulo o combina los dos.</p>
            </div>
            <div className="landing-actions">
              <a className="landing-cta landing-cta--brand" href="#propuesta">Armar mi plan <ArrowRightIcon aria-hidden="true" /></a>
              <a className="landing-cta landing-cta--outline" href="#modulos">Probar módulos</a>
            </div>
          </div>
          <div className="scene-stage">
            <MotionStudio proposal={proposal} select={select} />
          </div>
        </div>
      </div>
    </section>
  );
}
