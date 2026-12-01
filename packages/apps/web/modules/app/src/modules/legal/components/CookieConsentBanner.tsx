import { observer } from "mobx-react-lite";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { ArtMark } from "@/brand/SceneArt";
import { legalDocuments } from "../documents/legalDocuments";
import { LEGAL_PATHS } from "../paths";
import { cookieConsentStore } from "../stores/cookieConsent.store";
import { LegalSwitch } from "./LegalSwitch";
import "../styles/legal-overlays.css";

type CookieTabId = "policy" | "declaration" | "about";

const cookiesDocument = legalDocuments.find((doc) => doc.id === "cookies");

/**
 * Wide horizontal Cookie Consent bar anchored to the bottom of the viewport.
 * Left column: title, effective date, and 3 inline tabs sourced from `legalDocuments.ts`.
 * Right column: primary action buttons and modern `LegalSwitch` toggles for real Necto categories.
 */
export const CookieConsentBanner = observer(() => {
  const store = cookieConsentStore;
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<CookieTabId>("policy");
  const [draftPreferences, setDraftPreferences] = useState(store.preferencesEnabled);

  useEffect(() => {
    setDraftPreferences(store.preferencesEnabled);
  }, [store.preferencesEnabled, store.bannerOpen, store.view]);

  useEffect(() => {
    if (store.view === "customize") {
      setActiveTab("declaration");
    }
  }, [store.view]);

  if (!store.bannerOpen) return null;

  const effectiveDate = cookiesDocument?.effectiveDate ?? "14 de septiembre de 2026";

  return (
    <div className="necto-cookie-layer">
      <div className="necto-cookie-backdrop" aria-hidden="true" />
      <aside
        className="necto-cookie-bar"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${baseId}-title`}
      >
        <div className="nc-bar-grid">
        {/* LEFT COLUMN — Title, Version Metadata, 3 Inline Tabs & Copy */}
        <div className="nc-bar-info">
          <div className="nc-bar-heading-row">
            <span className="nl-brand-badge nl-brand-badge-sm" aria-hidden="true">
              <svg viewBox="0 0 28 28" width="18" height="18">
                <ArtMark x={2} y={2} size={24} />
              </svg>
            </span>
            <div className="nc-bar-titles">
              <div className="nc-bar-title-line">
                <h2 id={`${baseId}-title`} className="nc-bar-title">
                  Este sitio usa cookies
                </h2>
                {store.alwaysShowOnLoad && <span className="nc-test-pill">Modo pruebas</span>}
              </div>
              <p className="nc-bar-meta">
                Declaración de cookies · Versión {store.policyVersion} · Vigencia: {effectiveDate}
              </p>
            </div>
          </div>

          <div className="nc-tabs" role="tablist" aria-label="Información sobre cookies">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "policy"}
              className="nc-tab"
              data-active={activeTab === "policy" ? "true" : "false"}
              onClick={() => setActiveTab("policy")}
            >
              Política de cookies
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "declaration"}
              className="nc-tab"
              data-active={activeTab === "declaration" ? "true" : "false"}
              onClick={() => setActiveTab("declaration")}
            >
              Qué guardamos
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "about"}
              className="nc-tab"
              data-active={activeTab === "about" ? "true" : "false"}
              onClick={() => setActiveTab("about")}
            >
              Acerca de las cookies
            </button>
          </div>

          <div className="nc-tab-panel" role="tabpanel">
            {activeTab === "policy" && (
              <p>
                Usamos cookies esenciales para que Necto funcione de forma segura y, si lo autorizas, cookies de
                preferencias para recordar el tema visual y el estado de la interfaz. No instalamos cookies
                publicitarias ni analíticas de terceros.{" "}
                <Link to={LEGAL_PATHS.cookies} className="nc-inline-link">
                  Ver documento completo
                </Link>
              </p>
            )}

            {activeTab === "declaration" && (
              <ul className="nc-declaration-list">
                <li>
                  <strong>Esenciales (siempre activas):</strong> sesión segura, funcionamiento de formularios en curso
                  y registro de tu decisión de consentimiento.
                </li>
                <li>
                  <strong>Preferencias (opcional):</strong> recuerda si prefieres tema claro u oscuro y el estado de la
                  barra lateral en este navegador.
                </li>
              </ul>
            )}

            {activeTab === "about" && (
              <p>
                Las cookies y el almacenamiento local del navegador son pequeños archivos que ayudan a reconocer tu
                sesión y tus ajustes sin pedirlos en cada pantalla. Puedes cambiar tu elección cuando quieras desde la{" "}
                <Link to={LEGAL_PATHS.cookies} className="nc-inline-link">
                  Política de Cookies
                </Link>
                .
              </p>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN — Actions & Modern Switches */}
        <div className="nc-bar-controls">
          <div className="nc-bar-actions">
            <button
              type="button"
              className="nc-btn nc-btn-primary"
              onClick={() => store.savePreferences(draftPreferences)}
            >
              Aceptar cookies
            </button>
            <button
              type="button"
              className="nc-btn nc-btn-secondary"
              onClick={() => store.rejectOptional()}
            >
              Solo esenciales
            </button>
          </div>

          <div className="nc-bar-settings">
            <p className="nc-bar-settings-label">Configura tus cookies</p>
            <div className="nc-bar-switch-grid">
              <div className="nc-bar-switch-item">
                <LegalSwitch
                  checked
                  disabled
                  size="sm"
                  onChange={() => undefined}
                  ariaLabelledBy={`${baseId}-essential-label`}
                />
                <span id={`${baseId}-essential-label`} className="nc-bar-switch-text">
                  Esenciales <em className="nc-bar-always">(siempre)</em>
                </span>
              </div>

              <div className="nc-bar-switch-item">
                <LegalSwitch
                  id={`${baseId}-pref-switch`}
                  checked={draftPreferences}
                  size="sm"
                  onChange={setDraftPreferences}
                  ariaLabelledBy={`${baseId}-pref-label`}
                />
                <label
                  htmlFor={`${baseId}-pref-switch`}
                  id={`${baseId}-pref-label`}
                  className="nc-bar-switch-text nc-bar-switch-label"
                >
                  Preferencias
                </label>
              </div>
            </div>
          </div>
        </div>
        </div>
      </aside>
    </div>
  );
});
