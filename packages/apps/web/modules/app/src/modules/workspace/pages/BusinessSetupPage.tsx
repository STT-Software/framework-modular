import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { BusinessWizard, businessErrorMessage, businessesApi, BusinessesError, type Business } from "@/modules/businesses";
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

  const goBack = () => navigate(BUSINESSES_PATH);
  const isError = Boolean(id) && loaded.state === "error" && loaded.id === id;
  const isLoading = Boolean(id) && !isError && (loaded.state !== "ready" || loaded.business?.id !== id);
  const wizardBusiness = id && loaded.state === "ready" && loaded.business?.id === id ? loaded.business : undefined;

  return (
    <WorkspaceLayout section={id ? "Editar negocio" : "Crear negocio"}>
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
      {!isLoading && !isError && (
        // The key makes a different business start a fresh form instead of reusing the previous one's state.
        <BusinessWizard key={wizardBusiness?.id ?? "new"} business={wizardBusiness} onCancel={goBack} onSaved={goBack} />
      )}
    </WorkspaceLayout>
  );
}
