import { observer } from "mobx-react-lite";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { LEGAL_PATHS } from "../paths";
import { cookieConsentStore } from "../stores/cookieConsent.store";
import { LegalSwitch } from "./LegalSwitch";
import "../styles/legal-overlays.css";

/**
 * Calm, minimalist full-width Cookie Consent bar anchored to the bottom of the viewport.
 * Prioritizes clear plain-language copy, large high-contrast typography, generous horizontal
 * breathing room, and clean screen-reader accessibility without visual clutter.
 */
export const CookieConsentBanner = observer(() => {
  const store = cookieConsentStore;
  const baseId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [draftPreferences, setDraftPreferences] = useState(store.preferencesEnabled);

  useEffect(() => {
    setDraftPreferences(store.preferencesEnabled);
  }, [store.preferencesEnabled, store.bannerOpen, store.view]);

  useEffect(() => {
    if (!store.bannerOpen) return;
    const frame = window.requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [store.bannerOpen]);

  if (!store.bannerOpen) return null;

  return (
    <div className="necto-cookie-layer">
      <div className="necto-cookie-backdrop" aria-hidden="true" />
      <aside
        className="necto-cookie-bar"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${baseId}-title`}
        aria-describedby={`${baseId}-desc`}
      >
        <div className="nc-bar-inner">
          <div className="nc-bar-copy">
            <h2 id={`${baseId}-title`} ref={titleRef} tabIndex={-1} className="nc-bar-title">
              Usamos cookies en Necto
            </h2>
            <p id={`${baseId}-desc`} className="nc-bar-desc">
              Solo guardamos cookies esenciales para que la plataforma funcione y, si lo deseas, preferencias para
              recordar tu tema visual. No usamos publicidad ni rastreo de terceros.{" "}
              <Link to={LEGAL_PATHS.cookies} className="nc-inline-link">
                Leer política de cookies
              </Link>
            </p>
          </div>

          <div className="nc-bar-right">
            <div className="nc-bar-switches" role="group" aria-label="Preferencias de cookies">
              <div className="nc-bar-switch-row">
                <LegalSwitch
                  checked
                  disabled
                  size="md"
                  onChange={() => undefined}
                  ariaLabel="Cookies esenciales, siempre activas"
                />
                <span className="nc-bar-switch-name">Esenciales</span>
              </div>

              <div className="nc-bar-switch-row">
                <LegalSwitch
                  id={`${baseId}-pref-switch`}
                  checked={draftPreferences}
                  size="md"
                  onChange={setDraftPreferences}
                  ariaLabelledBy={`${baseId}-pref-label`}
                />
                <label
                  htmlFor={`${baseId}-pref-switch`}
                  id={`${baseId}-pref-label`}
                  className="nc-bar-switch-name nc-bar-switch-label"
                >
                  Preferencias
                </label>
              </div>
            </div>

            <div className="nc-bar-actions">
              <button
                type="button"
                className="nc-btn nc-btn-primary nc-btn-lg"
                onClick={() => store.savePreferences(draftPreferences)}
              >
                Aceptar
              </button>
              <button
                type="button"
                className="nc-btn nc-btn-outline-strong nc-btn-lg"
                onClick={() => store.rejectOptional()}
              >
                Solo esenciales
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
});
