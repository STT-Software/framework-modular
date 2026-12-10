import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Select } from "@/elements/form/select";
import { Button } from "@/elements/ui/button";
import { businessesStore } from "@/modules/businesses";
import { HELP_PATH } from "@/modules/help";
import { onboardingProfileStore, serviceErrorMessage } from "@/modules/onboarding";
import {
  loadProfilePreferences, PROFILE_LANGUAGES, PROFILE_TIMEZONES, saveProfilePreferences,
  superAdminSessionStore, useProfilePreferences, type ProfilePreferences,
} from "@/modules/super-admin-auth";
import { PageMeta } from "@/shell/meta";
import { cn } from "@/utils";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { ProfilePhoneField } from "../components/ProfilePhoneField";
import { initialsOf } from "../initials";
import { BUSINESSES_PATH } from "../paths";
import { formatPhoneDisplay, parseBrowserDevice } from "../profile/profileHelpers";

const FALLBACK_NAME = "Superadministrador";

function CheckCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="m8.5 12.2 2.4 2.4 4.8-5.1"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PendingCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 3" />
    </svg>
  );
}

function ChevronUpIcon({ rotated = false }: { rotated?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("transition-transform duration-200", rotated && "rotate-180")}
    >
      <path
        d="m6 14 6-6 6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m9 6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function InfoCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 11v5m0-8h.01"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8 10.5V7.5a4 4 0 0 1 8 0v3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function KeyShieldIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3 5 6v6c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="m9.5 12.2 1.8 1.8 3.5-3.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PasskeyIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9.5" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M3.5 19.5a6 6 0 0 1 11-3.3M15.5 14a2.5 2.5 0 1 0 3.5 3.5l1.5 1.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DeviceIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 20h8M12 16.5V20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function SignOutMiniIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Account and security profile page (`/workspace/profile`) backed by live SuperAdmin & onboarding data. */
const AccountProfile = observer(function AccountProfile() {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const superAdmin = superAdminSessionStore.superAdmin;
  const accountId = superAdmin?.id ?? null;
  const username = superAdmin?.username ?? FALLBACK_NAME;
  const email = superAdmin?.email ?? "";
  const onboardingProfile = onboardingProfileStore.currentProfile;
  const formattedPhone = formatPhoneDisplay(onboardingProfile?.phone);
  const { status, loadError } = onboardingProfileStore;
  const profilePending = status === "idle" || status === "loading";
  const businessCount = businessesStore.count;
  const countError = businessCount === null && businessesStore.countError !== null;

  const [securityOpen, setSecurityOpen] = useState(true);
  const prefs = useProfilePreferences(accountId);
  const [prefsSavedNotice, setPrefsSavedNotice] = useState(false);
  const [unsavedPrefs, setUnsavedPrefs] = useState<ProfilePreferences | null>(null);
  const [loadFailure, setLoadFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const profileError = loadError ? serviceErrorMessage(loadError) : status === "error" ? loadFailure : null;

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let active = true;
    setLoadFailure(null);
    void onboardingProfileStore.ensureLoaded(attempt ? { maxAgeMs: 0 } : {}).catch((failure) => {
      if (active) setLoadFailure(serviceErrorMessage(failure));
    });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!prefsSavedNotice) return;
    const timer = window.setTimeout(() => setPrefsSavedNotice(false), 2200);
    return () => window.clearTimeout(timer);
  }, [prefsSavedNotice]);

  const deviceLabel = useMemo(
    () => parseBrowserDevice(typeof navigator !== "undefined" ? navigator.userAgent : ""),
    [],
  );

  const selectedTimezoneLabel = useMemo(
    () => PROFILE_TIMEZONES.find((tz) => tz.value === prefs.timezone)?.label ?? prefs.timezone,
    [prefs.timezone],
  );

  const shortAccountId = accountId ? `NECTO-${accountId.slice(-6).toUpperCase()}` : "—";

  function savePreferences(next: ProfilePreferences) {
    const saved = saveProfilePreferences(accountId, next);
    setPrefsSavedNotice(saved);
    setUnsavedPrefs(saved ? null : next);
  }

  const updatePreference = (key: keyof ProfilePreferences, value: string) => {
    savePreferences({ ...(unsavedPrefs ?? loadProfilePreferences(accountId)), [key]: value });
  };

  return (
    <WorkspaceLayout
      section="Mi perfil"
      className="ws-enter"
      announcement={prefsSavedNotice ? "Preferencia de cuenta guardada." : ""}
    >
      <PageMeta title="Necto · Cuenta y seguridad" />

      <div className="ws-account">
        <header className="ws-account-header">
          <h1 ref={headingRef} tabIndex={-1}>
            Cuenta y seguridad
          </h1>
          <p>Administra la información de tu cuenta de Superadministrador, tus preferencias y tu sesión.</p>
        </header>

        {/* 1. Account security overview card */}
        <section className="ws-account-card ws-account-security" aria-label="Seguridad de la cuenta">
          <button
            type="button"
            className="ws-account-security-toggle"
            aria-expanded={securityOpen}
            onClick={() => setSecurityOpen((open) => !open)}
          >
            <ChevronUpIcon rotated={!securityOpen} />
            <span>Estado de seguridad de la cuenta</span>
          </button>

          {securityOpen && (
            <ul className="ws-account-checklist">
              <li className="is-done">
                <span className="ws-account-check-icon" aria-hidden="true">
                  <CheckCircleIcon />
                </span>
                <span>
                  Correo electrónico verificado{email ? ` (${email})` : ""}
                </span>
              </li>
              {profilePending ? (
                <li><SkeletonGroup label="Cargando el estado del teléfono"><Skeleton width={190} /></SkeletonGroup></li>
              ) : status === "error" ? (
                <li>Estado del teléfono no disponible.</li>
              ) : (
                <li className={formattedPhone ? "is-done" : "is-pending"}>
                  <span className="ws-account-check-icon" aria-hidden="true">
                    {formattedPhone ? <CheckCircleIcon /> : <PendingCircleIcon />}
                  </span>
                  <span>
                    {formattedPhone
                      ? `Teléfono de contacto registrado (${formattedPhone})`
                      : "Teléfono de contacto aún sin registrar"}
                  </span>
                </li>
              )}
              <li className="is-done">
                <span className="ws-account-check-icon" aria-hidden="true">
                  <CheckCircleIcon />
                </span>
                <span>Acceso protegido con contraseña de Superadministrador</span>
              </li>
            </ul>
          )}

          <div className="ws-account-security-banner">
            <span className="ws-account-banner-icon" aria-hidden="true">
              <InfoCircleIcon />
            </span>
            {countError && (
              <div role="alert" className="flex flex-wrap items-center gap-2">
                <span>No pudimos consultar cuántos negocios administras.</span>
                <Button variant="outline" onClick={() => void businessesStore.ensureCount()}>Reintentar</Button>
              </div>
            )}
            {businessCount === null && !countError && (
              <SkeletonGroup label="Cargando la cantidad de negocios"><Skeleton width={180} /></SkeletonGroup>
            )}
            {businessCount !== null && (
              <p>
                Tu cuenta administra{" "}
                <strong>{businessCount} {businessCount === 1 ? "negocio" : "negocios"}</strong>{" "}
                en este workspace. <Link to={HELP_PATH}>Más información</Link>
              </p>
            )}
          </div>
        </section>

        {/* 2. Account information & regional preferences */}
        <section className="ws-account-section" aria-labelledby="ws-account-info-title">
          <div className="ws-account-section-head">
            <h2 id="ws-account-info-title">Información de la cuenta</h2>
            {prefsSavedNotice && (
              <span className="ws-account-saved-chip" role="status">
                Preferencia guardada
              </span>
            )}
          </div>

          <div className="ws-account-card ws-account-info-card">
            {profileError && (
              <div role="alert" className="bs-error-banner flex-wrap">
                <span>{onboardingProfile ? "No pudimos actualizar el perfil. Se muestran los últimos datos guardados." : "No pudimos cargar tu perfil."} {profileError}</span>
                <Button variant="outline" onClick={() => setAttempt((current) => current + 1)}>Reintentar</Button>
              </div>
            )}
            <div className="ws-account-identity">
              <div className="ws-account-identity-left">
                <span className="ws-account-avatar" aria-hidden="true">
                  {initialsOf(username)}
                </span>
                <div className="ws-account-identity-copy">
                  <strong>{username}</strong>
                  <div className="ws-account-email-row">
                    <span>{email || "Sin correo registrado"}</span>
                    {email && (
                      <span className="ws-account-verified-badge">
                        ✓ Verificado
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                className="ws-account-manage-btn"
                onClick={() => navigate(BUSINESSES_PATH)}
              >
                Mis negocios
              </Button>
            </div>

            <dl className="ws-account-facts">
              <div>
                <dt>Teléfono de contacto</dt>
                <dd className={formattedPhone ? undefined : "is-muted"}>
                  {profilePending ? (
                    <SkeletonGroup label="Cargando el teléfono de contacto"><Skeleton width={144} /></SkeletonGroup>
                  ) : status === "ready" && onboardingProfile ? (
                    <ProfilePhoneField phone={onboardingProfile.phone} />
                  ) : "No disponible"}
                </dd>
              </div>
              <div>
                <dt>Rol y cuenta</dt>
                <dd>
                  Superadministrador <span className="ws-account-id-tag">{shortAccountId}</span>
                </dd>
              </div>
            </dl>

            <div className="ws-account-prefs">
              <div className="ws-account-field">
                <span className="ws-account-field-label">Idioma de preferencia</span>
                <Select
                  key={accountId}
                  name="language"
                  aria-label="Idioma de preferencia"
                  aria-describedby="ws-language-hint"
                  options={[...PROFILE_LANGUAGES]}
                  defaultValue={prefs.language}
                  onChange={(value) => updatePreference("language", value)}
                />
                <p id="ws-language-hint" className="ws-account-field-hint">
                  El dictado del asistente usa esta variante de español. Las fechas y horas de las invitaciones y los códigos temporales usan su formato regional.
                </p>
              </div>

              <div className="ws-account-field">
                <span className="ws-account-field-label">Zona horaria</span>
                <Select
                  key={accountId}
                  name="timezone"
                  aria-label="Zona horaria"
                  aria-describedby="ws-timezone-hint"
                  options={[...PROFILE_TIMEZONES]}
                  defaultValue={prefs.timezone}
                  onChange={(value) => updatePreference("timezone", value)}
                />
                <p id="ws-timezone-hint" className="ws-account-field-hint">
                  Define la hora de inicio de las conversaciones del asistente y las horas que ves en las invitaciones y los códigos temporales.
                </p>
              </div>
              {unsavedPrefs && (
                <div role="alert" className="bs-error-banner flex-wrap">
                  <span>No se pudo guardar la preferencia en este navegador.</span>
                  <Button variant="outline" onClick={() => savePreferences(unsavedPrefs)}>Reintentar</Button>
                </div>
              )}
            </div>
          </div>

          <p className="ws-account-footnote">
            Estas preferencias se guardan para tu cuenta en este navegador. Cada negocio tiene su propia configuración en el directorio.
          </p>
        </section>

        {/* 3. Sign-in methods */}
        <section className="ws-account-section" aria-labelledby="ws-account-auth-title">
          <h2 id="ws-account-auth-title">Métodos de inicio de sesión</h2>

          <div className="ws-account-card ws-account-list-card">
            <div className="ws-account-list-row">
              <div className="ws-account-list-left">
                <span className="ws-account-row-icon" aria-hidden="true">
                  <LockIcon />
                </span>
                <div>
                  <strong>Correo y contraseña</strong>
                  <span>{email || "Acceso principal del Superadministrador"}</span>
                </div>
              </div>
              <span className="ws-account-pill is-active">Activado</span>
            </div>

            <button
              type="button"
              className="ws-account-list-row is-clickable"
              onClick={() => navigate(BUSINESSES_PATH)}
            >
              <div className="ws-account-list-left">
                <span className="ws-account-row-icon" aria-hidden="true">
                  <KeyShieldIcon />
                </span>
                <div>
                  <strong>Accesos OTP para equipos</strong>
                  <span>Administradores y operadores ingresan con código de un solo uso por correo</span>
                </div>
              </div>
              <span className="ws-account-row-action">
                <span>Gestionar</span>
                <ChevronRightIcon />
              </span>
            </button>

            <div className="ws-account-list-row">
              <div className="ws-account-list-left">
                <span className="ws-account-row-icon" aria-hidden="true">
                  <PasskeyIcon />
                </span>
                <div>
                  <strong>Clave de acceso (Passkey)</strong>
                  <span>Inicio de sesión sin contraseña con biometría del dispositivo</span>
                </div>
              </div>
              <span className="ws-account-pill">Próximamente</span>
            </div>
          </div>
        </section>

        {/* 4. Devices & current session */}
        <section className="ws-account-section" aria-labelledby="ws-account-devices-title">
          <h2 id="ws-account-devices-title">Dispositivos</h2>

          <div className="ws-account-card ws-account-list-card">
            <div className="ws-account-list-row">
              <div className="ws-account-list-left">
                <span className="ws-account-row-icon" aria-hidden="true">
                  <DeviceIcon />
                </span>
                <div>
                  <div className="ws-account-device-title">
                    <strong>{deviceLabel}</strong>
                    <span className="ws-account-device-badge">Este dispositivo</span>
                  </div>
                  <span>Sesión activa · {selectedTimezoneLabel}</span>
                </div>
              </div>

              <button
                type="button"
                className="ws-account-signout-btn"
                onClick={() => superAdminSessionStore.signOut()}
                aria-label="Cerrar sesión en este dispositivo"
                title="Cerrar sesión"
              >
                <SignOutMiniIcon />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </WorkspaceLayout>
  );
});

export default observer(function ProfilePage() {
  return <AccountProfile key={superAdminSessionStore.superAdmin?.id} />;
});
