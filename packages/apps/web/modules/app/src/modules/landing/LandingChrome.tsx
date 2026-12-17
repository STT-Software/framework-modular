import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import ArrowRightIcon from "@heroicons/react/24/outline/ArrowRightIcon";
import Bars3Icon from "@heroicons/react/24/outline/Bars3Icon";
import XMarkIcon from "@heroicons/react/24/outline/XMarkIcon";
import { NectoLogo } from "@/brand/NectoLogo";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { landingNavigation } from "./navigation";
import { ArrowUpRightIcon } from "@heroicons/react/24/outline";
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
          onClick={() => setMenuOpen(!menuOpen)}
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

export function HeroSection({ onExplore }: { onExplore: (index: number) => void }) {
  const [index, setIndex] = useState(0);
  return (
    <section className="landing-hero" id="inicio" aria-labelledby="landing-hero-title" tabIndex={-1}>
      <div className="landing-hero-inner landing-container">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span aria-hidden="true" />Gestión para negocios</p>
          <div className="scene-copy">
            <h1 id="landing-hero-title">Tu negocio, <em>conectado.</em></h1>
            <p className="landing-hero-description">Con Necto, tu equipo gestiona pedidos, citas y turnos desde un solo lugar y sabe a quién atender en cada momento.</p>
          </div>
          <div className="landing-actions">
            <a className="landing-cta landing-cta--brand" href="#modulos" onClick={() => onExplore(index)}>Ver en acción <ArrowRightIcon aria-hidden="true" /></a>
            <a className="landing-cta landing-cta--outline" href="#demo">Solicitar una demo</a>
          </div>
        </div>
        <div className="scene-stage">
          <MotionStudio index={index} select={setIndex} onExplore={onExplore} />
        </div>
      </div>
    </section>
  );
}
