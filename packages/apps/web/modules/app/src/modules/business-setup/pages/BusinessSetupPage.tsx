import "../styles/business-setup.css";
import { observer } from "mobx-react-lite";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  BusinessWorkspaceShell,
  type BusinessWorkspaceNavItem,
} from "@/components/configuration/BusinessWorkspaceShell";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { adminAccessStore } from "@/modules/business-access";
import { useDashboardReady } from "@/modules/business-dashboard/public";
import type { ModuleId } from "@/modules/businesses";
import { PageMeta } from "@/shell/meta";
import { ModulesView } from "../components/ModulesView";
import { SavedDialog } from "../components/SavedDialog";
import { STEP_TITLES, Wizard } from "../components/Wizard";
import {
  hasModuleConfiguration,
  isConfigurableModule,
  moduleConfigurationPath,
  operationPath,
} from "../moduleNavigation";
import { businessSetupStore } from "../stores/businessSetup.store";
import { SETUP_STEPS, type SetupStep } from "../types";

type View = SetupStep | "modules";

const isStep = (value: string | undefined): value is SetupStep =>
  SETUP_STEPS.includes(value as SetupStep);

const pathOf = (businessId: string, view: View) =>
  `/business/setup/${businessId}${view === "modules" ? "" : `/${view}`}`;

/**
 * Initial business setup for the business administrator (authenticated via `business-access`):
 * `/business/setup/:businessId` (modules home) and `/business/setup/:businessId/:step`
 * (`data`, `schedule`, `category`, `review`). Every step saves to the server on navigation so
 * reloading or returning later restores saved progress.
 */
const BusinessSetupPage = observer(() => {
  const { businessId, step: stepParam } = useParams();
  const navigate = useNavigate();
  const store = businessSetupStore;
  const view: View = isStep(stepParam) ? stepParam : "modules";
  const [saved, setSaved] = useState(false);

  // Without a business ID in the URL: open the sole administered business, or send to access picker.
  useEffect(() => {
    if (businessId) return;
    let cancelled = false;
    void (async () => {
      let target = "/business/access";
      try {
        if (await adminAccessStore.ensureSession()) {
          const only =
            adminAccessStore.businesses.length === 1 ? adminAccessStore.businesses[0] : null;
          if (only) target = pathOf(only.id, "modules");
        }
      } catch {
        // Offline: the access page displays its own notice.
      }
      if (!cancelled) navigate(target, { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [businessId, navigate]);

  useEffect(() => {
    if (!businessId) return;
    void store.load(businessId);
    return () => store.reset();
  }, [businessId, store]);

  useEffect(() => {
    if (store.status === "signed-out") navigate("/business/access", { replace: true });
  }, [store.status, navigate]);

  // Persist the current wizard step on the server so reload/return resumes cleanly.
  useEffect(() => {
    if (store.status === "ready" && view !== "modules") void store.rememberStep(view);
  }, [store, store.status, view]);

  // Focus the first invalid field when validation fails on the data step.
  const firstError = store.firstFormError;
  useEffect(() => {
    if (view === "data" && firstError) document.getElementById(`no-${firstError}`)?.focus();
  }, [view, firstError]);

  const go = useCallback(
    async (target: View) => {
      if (!businessId || store.saving) return;
      const result = await store.leaveStep(view, target);
      if (!result.ok) {
        store.announce("Revisa los datos indicados.");
        navigate(pathOf(businessId, result.fix));
        return;
      }
      navigate(pathOf(businessId, target));
      window.scrollTo({ top: 0 });
    },
    [businessId, navigate, store, view],
  );

  const submit = useCallback(async () => {
    if (!businessId || store.saving) return;
    if (view !== "review") {
      await go(SETUP_STEPS[SETUP_STEPS.indexOf(view as SetupStep) + 1]);
      return;
    }
    const result = await store.complete();
    if (result.ok) {
      store.announce("Configuración base guardada. Puedes revisar el estado de tus módulos.");
      setSaved(true);
    } else if (result.fix) {
      store.announce("Revisa los datos indicados.");
      navigate(pathOf(businessId, result.fix));
    }
  }, [businessId, go, navigate, store, view]);

  const switchBusiness = async (id: string) => {
    if (!businessId || id === businessId) return;
    await store.leaveStep(view, "modules");
    navigate(pathOf(id, "modules"));
  };

  const state = store.state;
  const dashboardReady = useDashboardReady(
    businessId,
    `${state?.progress.baseReadyAt ?? ""}|${state?.modules.map((module) => module.settings.status).join(",") ?? ""}`,
  );
  const ready = store.status === "ready" && state !== null;
  const administered = adminAccessStore.businesses;
  const name = state?.profile.name ?? "tu negocio";
  const startStep: SetupStep =
    state && !state.progress.baseReady && state.progress.currentStep
      ? state.progress.currentStep
      : "data";

  const rawPersonName =
    adminAccessStore.access?.personName ??
    adminAccessStore.accesses.find((access) => access.businessId === businessId)?.personName ??
    "Administrador";

  const workspaceNavItems: BusinessWorkspaceNavItem[] =
    businessId && state
      ? [
          {
            id: "business-home",
            name: "Espacio del negocio",
            path: pathOf(businessId, "modules"),
            icon: "home" as const,
            active: view === "modules",
            badgeCount: state.modules.length,
            section: "workspace" as const,
          },
          ...state.modules.filter(hasModuleConfiguration).map((mod) => ({
            id: `module-${mod.id}`,
            name: mod.name,
            path:
              mod.settings.status === "ready"
                ? operationPath(businessId, mod.id)
                : moduleConfigurationPath(businessId, mod.id, false),
            icon: mod.id,
            readyDot: mod.settings.status === "ready",
            section: "workspace" as const,
          })),
          {
            id: "base-config",
            name: "Configuración base",
            path: pathOf(businessId, startStep),
            icon: "settings" as const,
            active: view !== "modules",
            section: "config" as const,
          },
          ...state.modules.filter(hasModuleConfiguration).map((mod) => ({
            id: `config-${mod.id}`,
            name: `Configurar ${mod.name}`,
            path: moduleConfigurationPath(businessId, mod.id, mod.settings.status === "ready"),
            icon: "settings" as const,
            section: "config" as const,
          })),
        ]
      : [];

  const isModulesView = view === "modules";
  const pageTitle = isModulesView
    ? `Necto · Espacio de trabajo de ${name}`
    : `Necto · ${STEP_TITLES[view]}`;

  return (
    <>
      <PageMeta title={pageTitle} />
      <BusinessWorkspaceShell
        hideSidebar
        hideBreadcrumb
        seamless
        className="bs-setup-root"
        businessId={businessId ?? ""}
        businessName={state ? state.profile.name : name}
        sectionLabel={isModulesView ? "Espacio de trabajo" : STEP_TITLES[view]}
        subtitle={isModulesView ? "Espacio de trabajo" : "Configuración base"}
        roleLabel="Administrador"
        personName={rawPersonName}
        personEmail={adminAccessStore.email || undefined}
        homePath={businessId ? pathOf(businessId, "modules") : "/business/access"}
        businesses={administered.map((business) => ({
          id: business.id,
          name: business.id === businessId && state ? state.profile.name : business.name,
          category: business.category,
          categoryOther: business.categoryOther,
        }))}
        quickLinks={
          businessId && state
            ? [
                {
                  id: "modules",
                  label: "Espacio del negocio",
                  description: "Directorio y configuración base del negocio",
                  active: isModulesView,
                  onSelect: () => {
                    if (!isModulesView) void go("modules");
                  },
                },
                ...state.modules.filter(hasModuleConfiguration).map((mod) => ({
                  id: mod.id,
                  label: `Módulo de ${mod.name}`,
                  description:
                    mod.settings.status === "ready"
                      ? "Configuración preparada · Abrir"
                      : "Configuración pendiente",
                  onSelect: () =>
                    navigate(
                      mod.settings.status === "ready"
                        ? operationPath(businessId, mod.id)
                        : moduleConfigurationPath(businessId, mod.id, false),
                    ),
                })),
              ]
            : []
        }
        navItems={workspaceNavItems}
        onSelectBusiness={(id) => void switchBusiness(id)}
        onSwitchSpace={() => navigate("/business/access")}
        onSignOut={() => {
          void adminAccessStore
            .leave("Sesión cerrada. Verifica tu correo para volver a entrar.")
            .then(() => navigate("/business/access", { replace: true }));
        }}
        disabled={store.saving}
      >
        {(store.status === "loading" || store.status === "idle") && (
          <div className={isModulesView ? "bs-setup-skeleton bs-setup-skeleton-home" : "bs-setup-skeleton bs-setup-skeleton-wizard"}>
            {isModulesView ? (
              <>
                <Skeleton height={224} radius={20} />
                <Skeleton width={210} height={24} radius={8} />
                <SkeletonGroup className="bs-setup-skeleton-grid">
                  <Skeleton height={184} radius={16} />
                  <Skeleton height={184} radius={16} />
                </SkeletonGroup>
              </>
            ) : (
              <>
                <Skeleton height={48} radius={14} />
                <Skeleton height={144} radius={18} />
                <Skeleton height={320} radius={18} />
              </>
            )}
          </div>
        )}

        {store.status === "unavailable" && (
          <div className="bs-setup-state-wrap">
            <div className="bs-setup-state-card">
              <h2>Este negocio ya no está disponible para ti</h2>
              <p>
                Pudo haberse pausado o asignarse a otra persona. Entra de nuevo para ver los
                negocios que administras.
              </p>
              <Link className="bs-setup-state-link" to="/business/access">
                Ir al acceso
              </Link>
            </div>
          </div>
        )}

        {store.status === "error" && (
          <div className="bs-setup-state-wrap">
            <div className="bs-setup-state-card">
              <h2>No pudimos abrir la configuración</h2>
              <p>{store.error}</p>
              <Button
                variant="primary"
                className="bs-btn-primary"
                onClick={() => businessId && void store.load(businessId)}
              >
                Reintentar
              </Button>
            </div>
          </div>
        )}

        {ready && isModulesView && (
          <ModulesView
            dashboardReady={dashboardReady}
            onStart={() => void go(startStep)}
            onConfigure={(moduleId) => {
              const targetModule = state?.modules.find((mod) => mod.id === moduleId);
              if (businessId && isConfigurableModule(moduleId)) {
                navigate(
                  moduleConfigurationPath(
                    businessId,
                    moduleId,
                    targetModule?.settings.status === "ready",
                  ),
                );
                return;
              }
              store.setHoursScope(moduleId as ModuleId);
              void go("data");
            }}
            onOpenOperation={(moduleId) => {
              if (!businessId) return;
              navigate(
                moduleId ? operationPath(businessId, moduleId) : `/business/app/${businessId}`,
              );
            }}
          />
        )}

        {ready && !isModulesView && businessId && (
          <Wizard
            step={view}
            categoryPath={pathOf(businessId, "category")}
            onGo={(target) => void go(target)}
            onSubmit={() => void submit()}
            onViewModule={(moduleId) => {
              store.setHoursScope(moduleId as ModuleId);
              void go("schedule");
            }}
          />
        )}

        <SavedDialog
          open={saved}
          onClose={() => {
            setSaved(false);
            if (businessId) navigate(pathOf(businessId, "modules"), { replace: true });
          }}
        />

        <p className="bs-sr-only" role="status" aria-live="polite">
          {store.announcement}
        </p>
      </BusinessWorkspaceShell>
    </>
  );
});

export default BusinessSetupPage;
