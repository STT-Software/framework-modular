import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { ConfigSignOutButton, ConfigStepNav } from "@/components/configuration/ConfigWizardControls";
import { ConfigBusinessSwitcher } from "@/components/configuration/ConfigBusinessSwitcher";
import { RoleShieldBadge } from "@/components/configuration/RoleShieldBadge";
import { Button } from "@/elements/ui/button";
import { CalenderIcon, ChevronLeftIcon } from "@/icons";
import { AccessError, adminAccessStore } from "@/modules/business-access/public";
import { WorkspaceSupportDropdown, WorkspaceSupportWidget } from "@/modules/workspace/public";
import { ThemeIconButton } from "@/shell";
import { PageMeta } from "@/shell/meta";
import "@/css/business-configuration.css";
import "./setup.css";
import { agendamientoOperationPath } from "./public";
import { AgendaApiError, agendamientoApi } from "./api";
import { ProfilePanel, RulesPanel, SetupGuide } from "./components/SetupPanels";
import { ReviewPanel } from "./components/ReviewPanel";
import { OperatorsPanel, ProfessionalsPanel } from "./components/TeamPanels";
import { STEPS, settingsOf, type Settings, type SetupState, type Step } from "./configuration";

function messageFor(error: unknown) {
  if (error instanceof AgendaApiError) {
    if (error.code === "agendamiento-concurrent-change") return "La configuración cambió en otra pestaña o sesión. Recarga los datos antes de seguir.";
    if (error.code === "agenda-open-appointments") return "Hay citas abiertas que quedarían sin horario o sin profesional. Reprográmalas, complétalas o cancélalas antes de guardar este cambio.";
    if (error.fields.professionals) return "Conserva al menos un profesional con disponibilidad para ofrecer citas.";
    if (Object.keys(error.fields).some((field) => field.endsWith(".permissions"))) return "Selecciona al menos una sección operativa para cada operador nuevo o editado.";
  }
  if (error instanceof AccessError) {
    if (error.kind === "forbidden" || error.kind === "not-found") return "Este negocio no está disponible para tu cuenta o no tiene Agendamiento asignado.";
    if (error.status === 400) return "Revisa los datos de los profesionales, las reglas y los operadores antes de guardar.";
    if (error.kind === "timeout" || error.kind === "network") return "Revisa tu conexión e inténtalo de nuevo.";
  }
  return "No pudimos completar la solicitud. Inténtalo de nuevo.";
}

const SetupWizard = observer(({ businessId, stepParam }: { businessId: string; stepParam: string | undefined }) => {
  const navigate = useNavigate();
  const root = `/business/agendamiento/${businessId}`;
  const directory = `/business/setup/${businessId}`;
  const [snapshot, setSnapshot] = useState<{ state: SetupState; draft: Settings } | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; conflict: boolean; canUndo: boolean } | null>(null);
  const [signOutError, setSignOutError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const saving = useRef(false);
  const lifetime = useRef<{ active: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const stepNav = useRef<HTMLElement>(null);

  useEffect(() => {
    const request = { active: true };
    lifetime.current = request;
    async function load() {
      try {
        if (!await adminAccessStore.ensureSession()) {
          if (request.active) setSessionExpired(true);
          return;
        }
        const state = await agendamientoApi.get(businessId);
        if (request.active) setSnapshot({ state, draft: settingsOf(state.configuration) });
      } catch (error) {
        if (!request.active) return;
        if (error instanceof AccessError && error.kind === "session-expired") setSessionExpired(true);
        else setLoadError(messageFor(error));
      }
    }
    void load();
    return () => { request.active = false; };
  }, [businessId, loadAttempt]);

  const step = STEPS.find(({ id }) => id === stepParam);
  const stepId = step?.id;
  const loaded = snapshot !== null;
  useEffect(() => {
    setEditing(false);
    if (!loaded || !stepId) return;
    heading.current?.focus({ preventScroll: true });
    const nav = stepNav.current;
    const active = nav?.querySelector<HTMLButtonElement>('[aria-current="step"]');
    if (!nav || !active) return;
    const revealStep = () => {
      if (nav.scrollWidth > nav.clientWidth) {
        nav.scrollLeft = active.offsetLeft + (active.offsetWidth - nav.clientWidth) / 2;
      }
    };
    revealStep();
    const resize = new ResizeObserver(revealStep);
    resize.observe(nav);
    return () => resize.disconnect();
  }, [stepId, loaded]);

  const reload = () => {
    setSnapshot(null);
    setSaveError(null);
    setLoadError("");
    setLoadAttempt((value) => value + 1);
  };

  if (sessionExpired) return <Navigate to="/business/access" replace />;

  if (!snapshot) {
    return (
      <main className="ag-root ag-status">
        <PageMeta title="Necto · Configuración de Agendamiento" />
        <div className="ag-card">
          {loadError ? (
            <>
              <h1>No pudimos abrir la configuración</h1>
              <p role="alert">{loadError}</p>
              <div className="ag-actions">
                <Link className="ag-back" to={directory}>Volver a módulos</Link>
                <Button className="ag-primary" onClick={reload}>Reintentar</Button>
              </div>
            </>
          ) : <p role="status">Cargando configuración de Agendamiento…</p>}
        </div>
      </main>
    );
  }

  const { state, draft } = snapshot;
  const { configuration, business, suggestedAvailability } = state;
  if (!step) {
    const savedStep = STEPS.find(({ id }) => id === configuration.currentStep) ?? STEPS[0];
    return <Navigate to={`${root}/${savedStep.id}`} replace />;
  }

  const update = (change: (settings: Settings) => Partial<Settings>) => {
    setSnapshot((current) => current && { ...current, draft: { ...current.draft, ...change(current.draft) } });
    if (!saveError?.conflict) setSaveError(null);
  };
  const persist = async (target: Step, onSaved: () => void, complete = false) => {
    if (saving.current || editing || saveError?.conflict) return;
    const request = lifetime.current;
    const dirty = draft.profile !== configuration.profile || draft.professionals !== configuration.professionals
      || draft.rules !== configuration.rules || draft.operators !== configuration.operators;
    if (!dirty && target === configuration.currentStep && !complete) {
      onSaved();
      return;
    }
    saving.current = true;
    setBusy(true);
    setSaveError(null);
    try {
      const saved = await agendamientoApi.save(businessId, configuration.revision, target, draft, complete);
      if (!request?.active) return;
      setSnapshot({ state: saved, draft: settingsOf(saved.configuration) });
      onSaved();
    } catch (error) {
      if (!request?.active) return;
      if (error instanceof AccessError && error.kind === "session-expired") navigate("/business/access", { replace: true });
      else {
        const problem = error instanceof AgendaApiError ? error : null;
        setSaveError({
          message: messageFor(error),
          conflict: problem?.code === "agendamiento-concurrent-change",
          canUndo: problem?.code === "agenda-open-appointments" || Boolean(problem?.fields.professionals),
        });
      }
    } finally {
      saving.current = false;
      if (request?.active) setBusy(false);
    }
  };
  const leave = (path: string) => void persist(step.id, () => navigate(path));
  const go = (target: Step) => {
    if (target === step.id) return;
    void persist(target, () => {
      navigate(`${root}/${target}`);
      window.scrollTo({ top: 0 });
    });
  };
  const signOut = async () => {
    if (saving.current || editing) return;
    saving.current = true;
    setBusy(true);
    setSignOutError("");
    try {
      await adminAccessStore.leave("Sesión cerrada. Verifica tu correo para volver a entrar.");
      if (adminAccessStore.error) setSignOutError(adminAccessStore.error);
      else navigate("/business/access", { replace: true });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const stepIndex = STEPS.indexOf(step);
  const previous = STEPS[stepIndex - 1];
  const next = STEPS[stepIndex + 1];
  const blocked = busy || Boolean(saveError?.conflict);
  const visited = new Set(configuration.visitedSteps);
  const businesses = adminAccessStore.businesses.filter((item) => item.modules.includes("agendamiento"));
  return (
    <section className="ag-root" aria-label="Configuración de Agendamiento">
      <PageMeta title={`Necto · Agendamiento · ${step.title}`} />
      <header className="ag-header">
        <Link to={directory} className="ag-logo" aria-label="Necto, mis módulos" aria-disabled={blocked || editing} onClick={(event) => {
          if (blocked || editing) {
            event.preventDefault();
            return;
          }
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          leave(directory);
        }}><NectoLogo width={161} height={23} /></Link>
        <div className="ag-header-context">
          <RoleShieldBadge role="Administrador" />
          <span className="ag-module-label"><CalenderIcon aria-hidden="true" />Agendamiento</span>
          <ConfigBusinessSwitcher
            className="ag-business-switcher"
            currentBusinessId={businessId}
            currentBusinessName={business.name}
            subtitle="Módulo de Agendamiento"
            businesses={businesses}
            quickLinks={[
              { id: "modules", label: "Panel de módulos", description: "Volver a los módulos de mi negocio", onSelect: () => leave(directory) },
              ...(configuration.readyAt ? [{ id: "agenda", label: "Abrir Agendamiento", onSelect: () => leave(agendamientoOperationPath(businessId)) }] : []),
            ]}
            onSelect={(id) => leave(`/business/agendamiento/${id}`)}
            onSwitchSpace={() => leave("/business/access")}
            disabled={blocked || editing}
          />
          <ThemeIconButton className="config-icon-button" />
          <WorkspaceSupportDropdown triggerClassName="config-icon-button" />
          <ConfigSignOutButton disabled={busy || editing} onClick={() => void signOut()} />
        </div>
      </header>
      <main className="ag-layout">
        <aside className="ag-sidebar">
          <button type="button" className="ag-back" disabled={blocked || editing} onClick={() => leave(directory)}>
            <ChevronLeftIcon aria-hidden="true" /> Volver a módulos
          </button>
          <div className="ag-sidebar-title">
            <span className="ag-module-symbol"><CalenderIcon aria-hidden="true" /></span>
            <strong>Agendamiento</strong>
          </div>
          <ConfigStepNav
            className="ag-steps"
            label="Pasos de Agendamiento"
            current={step.id}
            disabled={blocked || editing}
            navRef={stepNav}
            onSelect={go}
            steps={STEPS.map((item) => {
              const reviewed = item.id === "review" ? Boolean(configuration.readyAt) : visited.has(item.id);
              const valid = item.id !== "professionals" || draft.professionals.length > 0;
              const status = item.id !== step.id && reviewed ? valid ? "complete" : "invalid" : undefined;
              return { id: item.id, label: item.title, shortLabel: item.short, status };
            })}
          />
        </aside>
        <div className="ag-stage">
          {signOutError && <p className="ag-error" role="alert">{signOutError}</p>}
          <header className="ag-stage-heading">
            <span className="ag-eyebrow">PASO {stepIndex + 1} DE {STEPS.length} · CONFIGURACIÓN DE AGENDAMIENTO</span>
            <h1 tabIndex={-1} ref={heading}>{step.id === "review" ? "Revisar configuración de agendamiento" : step.title}</h1>
            <p>{step.description}</p>
          </header>
          <div className="config-step-workspace">
            <div className="config-form-col">
              <fieldset key={step.id} className="ag-content ag-panel-enter" aria-label={step.title} disabled={blocked}>
                {step.id === "profile" && <ProfilePanel profile={draft.profile} onChange={(profile) => update(() => ({ profile }))} />}
                {step.id === "professionals" && <ProfessionalsPanel items={draft.professionals} suggestedAvailability={suggestedAvailability} operators={draft.operators} slotMinutes={draft.rules.durationMinutes} onChange={(professionals) => update(() => ({ professionals }))} onEditing={setEditing} disabled={blocked} />}
                {step.id === "rules" && <RulesPanel rules={draft.rules} onChange={(change) => update(({ rules }) => ({ rules: { ...rules, ...change } }))} />}
                {step.id === "operators" && <OperatorsPanel items={draft.operators} professionals={draft.professionals} onChange={(operators) => update(() => ({ operators }))} onEditing={setEditing} disabled={blocked} />}
                {step.id === "review" && <ReviewPanel settings={draft} goTo={go} disabled={blocked} />}
              </fieldset>
              {saveError && <div role="alert" className="ag-error">
                <p>{saveError.message}</p>
                {saveError.conflict && <Button size="sm" variant="outline" onClick={reload}>Recargar datos</Button>}
                {saveError.canUndo && <Button size="sm" variant="outline" onClick={() => {
                  setSnapshot({ state, draft: settingsOf(configuration) });
                  setSaveError(null);
                }}>Descartar cambios de este paso</Button>}
              </div>}
              <footer className="ag-card-footer">
                <span>Paso {stepIndex + 1} de {STEPS.length}</span>
                <div className="ag-actions">
                  {previous && <Button variant="outline" disabled={blocked || editing} onClick={() => go(previous.id)}>Atrás</Button>}
                  <Button
                    className="ag-primary"
                    loading={busy}
                    disabled={blocked || editing || (!next && !draft.professionals.length)}
                    onClick={() => {
                      if (next) go(next.id);
                      else void persist("review", () => navigate(`/business/app/${businessId}`, { replace: true }), true);
                    }}
                  >{busy ? "Guardando…" : next ? "Siguiente" : "Guardar configuración de Agendamiento"}</Button>
                </div>
              </footer>
            </div>
            <aside className="config-guide-col"><SetupGuide key={step.id} step={step} settings={draft} /></aside>
          </div>
        </div>
      </main>
      <footer className="ag-footer"><span>© {new Date().getFullYear()} Necto</span></footer>
      <WorkspaceSupportWidget />
    </section>
  );
});

export default function AgendamientoSetupPage() {
  const { businessId, step } = useParams();
  if (!businessId) return <Navigate to="/business/access" replace />;
  return <SetupWizard key={businessId} businessId={businessId} stepParam={step} />;
}
