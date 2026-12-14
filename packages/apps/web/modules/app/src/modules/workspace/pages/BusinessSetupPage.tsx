import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useNavigate, useParams } from "react-router";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { isOwnerAdmin, OwnerBusinessButton, BusinessWizard, businessErrorMessage, businessesApi, businessesStore, BusinessesError, type Business } from "@/modules/businesses";
import { PageMeta } from "@/shell/meta";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { BUSINESSES_PATH } from "../paths";

type Loaded =
  | { state: "loading" }
  | { state: "error"; id: string; message: string; missing: boolean }
  | { state: "ready"; business?: Business };

/** The page to create a business, or to edit one when the address carries its id. */
export default function BusinessSetupPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [created, setCreated] = useState<Business | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>(id ? { state: "loading" } : { state: "ready" });

  useEffect(() => {
    if (!id) {
      setLoaded((current) => (current.state === "ready" && !current.business ? current : { state: "ready" }));
      return;
    }
    let cancelled = false;
    setLoaded({ state: "loading" });
    businessesApi
      .get(id)
      .then((business) => !cancelled && setLoaded({ state: "ready", business }))
      .catch(
        (failure: unknown) =>
          !cancelled &&
          setLoaded({
            state: "error",
            id,
            message: businessErrorMessage(failure),
            missing: failure instanceof BusinessesError && failure.kind === "not-found",
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const dirty = useRef(false);
  const [saving, setSaving] = useState(false);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const discardTitle = useId();
  const onDraftChange = useCallback((changed: boolean, submitting: boolean) => {
    dirty.current = changed;
    setSaving(submitting);
  }, []);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(useCallback((event) => {
    if (dirty.current) {
      event.preventDefault();
      event.returnValue = true;
    }
  }, []));
  const goBack = () => navigate(BUSINESSES_PATH);
  const keepEditing = () => {
    setPendingSignOut(false);
    if (blocker.state === "blocked") blocker.reset();
  };
  const discard = () => {
    if (saving) return;
    dirty.current = false;
    if (pendingSignOut) superAdminSessionStore.signOut();
    else if (blocker.state === "blocked") blocker.proceed();
  };
  const isError = Boolean(id) && loaded.state === "error" && loaded.id === id;
  const isLoading = Boolean(id) && !isError && (loaded.state !== "ready" || loaded.business?.id !== id);
  const wizardBusiness = id && loaded.state === "ready" && loaded.business?.id === id ? loaded.business : undefined;

  return (
    <WorkspaceLayout
      section={id ? "Editar negocio" : "Crear negocio"}
      onSignOut={() => {
        if (dirty.current) setPendingSignOut(true);
        else superAdminSessionStore.signOut();
      }}
      onBusinessDeleted={(deleted) => {
        if (deleted.id === id || deleted.id === created?.id) {
          dirty.current = false;
          navigate(BUSINESSES_PATH, { replace: true });
        }
      }}
    >
      <PageMeta title={id ? "Necto · Editar negocio" : "Necto · Crear negocio"} />
      {isLoading && (
        <SkeletonGroup className="bs-wiz" label="Cargando el negocio">
          <Skeleton width="30%" height={20} />
          <Skeleton height={48} radius={12} />
          <section className="bs-wiz-card sk-stack" aria-hidden="true">
            <Skeleton width="50%" height={26} />
            <Skeleton width="75%" />
            <Skeleton height={44} radius={8} />
          </section>
        </SkeletonGroup>
      )}
      {isError && loaded.state === "error" && (
        <div className="bs-state" role="alert">
          <p>{loaded.message}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {!loaded.missing && (
              <Button variant="primary" className="ws-primary" onClick={() => setAttempt((current) => current + 1)}>
                Reintentar
              </Button>
            )}
            <Button variant="outline" className="ws-secondary" onClick={goBack}>
              Volver a mis negocios
            </Button>
          </div>
        </div>
      )}
      {!id && created && (
        <div className="bs-wiz bs-wiz-created">
          <section className="bs-wiz-card bs-wiz-created-card" aria-label="Negocio creado">
            <span className="bs-wiz-created-badge" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path
                  d="M20 6 9 17l-5-5"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="bs-wiz-created-eyebrow">Negocio creado</span>
            <h1 className="bs-wiz-created-title">{created.name} está listo</h1>
            <p className="bs-wiz-created-subtitle">
              Puedes entrar directamente para configurar la operación de tu negocio sin código OTP, o volver a tu directorio cuando prefieras.
            </p>
            <div className="bs-wiz-created-actions">
              <OwnerBusinessButton
                business={created}
                variant="primary"
                size="md"
                className="bs-wiz-btn-primary"
                label="Configurar negocio ahora"
                onOpened={() => businessesStore.setNotice(null)}
              />
              <Button
                variant="outline"
                className="bs-wiz-btn-secondary"
                onClick={() => {
                  businessesStore.setNotice(null);
                  goBack();
                }}
              >
                Volver a mis negocios
              </Button>
            </div>
          </section>
        </div>
      )}
      {(id || !created) && !isLoading && !isError && (
        // The key makes a different business start a fresh form instead of reusing the previous one's state.
        <BusinessWizard key={wizardBusiness?.id ?? "new"} business={wizardBusiness} onCancel={goBack} onDraftChange={onDraftChange} onSaved={(saved) => {
          dirty.current = false;
          if (!id && isOwnerAdmin(saved, superAdminSessionStore.superAdmin?.email)) setCreated(saved);
          else goBack();
        }} />
      )}
      <ConfigModal open={pendingSignOut || blocker.state === "blocked"} onClose={keepEditing} labelledBy={discardTitle} className="bs-dialog">
        <div className="p-6 space-y-4">
          <h2 id={discardTitle} className="text-2xl font-bold text-[#190088] dark:text-white">¿Salir sin guardar?</h2>
          <p className="text-sm text-[#212121]/75 dark:text-[#ececec]/75">Se perderán los cambios que hiciste en este negocio.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="outline" className="ws-secondary" onClick={keepEditing}>Seguir editando</Button>
            <Button variant="primary" className="ws-primary" onClick={discard} disabled={saving}>Descartar cambios</Button>
          </div>
        </div>
      </ConfigModal>
    </WorkspaceLayout>
  );
}
