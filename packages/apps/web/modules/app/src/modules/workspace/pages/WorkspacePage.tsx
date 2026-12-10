import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/elements/ui/button";
import { businessErrorMessage, businessesApi, businessesStore, downloadBlob } from "@/modules/businesses";
import { PageMeta } from "@/shell/meta";
import { BusinessDirectory } from "../components/BusinessDirectory";
import { WorkspaceLayout } from "../components/WorkspaceLayout";
import { NEW_BUSINESS_PATH } from "../paths";

/**
 * Business directory screen (`/workspace/businesses`): lists the super admin's businesses with
 * search, filtering, pagination, CSV export, and quick access to create or inspect any business.
 */
const WorkspacePage = observer(() => {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const store = businessesStore;
  const notice = exported ? "Exportación lista. Se inició la descarga de negocios-necto.csv." : store.notice;
  const canExport = store.state === "ready" && store.total > 0;

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!exported) return;
    const timer = window.setTimeout(() => setExported(false), 6000);
    return () => window.clearTimeout(timer);
  }, [exported]);

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    setExported(false);
    try {
      downloadBlob(await businessesApi.exportCsv(store.filters), "negocios-necto.csv");
      setExported(true);
    } catch (failure) {
      setExportError(businessErrorMessage(failure));
    } finally {
      setExporting(false);
    }
  }

  return (
    <WorkspaceLayout section="Negocios" className="ws-enter">
      <PageMeta title="Necto · Directorio de negocios" />
      <div className="ws-businesses-page">
        <div className="ws-heading">
          <div>
            <span className="ws-eyebrow">MI WORKSPACE</span>
            <h1 id="ws-title" ref={headingRef} tabIndex={-1}>
              Directorio de negocios
            </h1>
            <p>Administra los negocios de tu cuenta, revisa sus módulos activos y gestiona sus accesos.</p>
          </div>
          <div className="ws-heading-actions">
            <span title={canExport ? "Exportar los negocios de esta vista" : "Disponible cuando la vista tenga resultados"}>
              <Button variant="outline" className="ws-secondary" disabled={!canExport || exporting} onClick={() => void exportCsv()}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 3v12m-4-4 4 4 4-4M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {exporting ? "Exportando…" : "Exportar CSV"}
              </Button>
            </span>
            <Button variant="primary" className="ws-primary" onClick={() => navigate(NEW_BUSINESS_PATH)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
              </svg>
              Crear negocio
            </Button>
          </div>
        </div>

        {notice && (
          <div className="bs-complete-banner bs-notice" role="status">
            <span className="bs-banner-body">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
                <path d="m8.5 12.2 2.3 2.3 4.7-4.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{notice}</span>
            </span>
            <button type="button" onClick={() => exported ? setExported(false) : store.setNotice(null)}>
              Cerrar
            </button>
          </div>
        )}

        {exportError && (
          <div className="bs-error-banner bs-notice" role="alert">
            <span className="bs-banner-body">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 8v4.5m0 3.2h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{exportError}</span>
            </span>
            <button type="button" onClick={() => setExportError(null)}>Cerrar</button>
          </div>
        )}

        <BusinessDirectory onCreate={() => navigate(NEW_BUSINESS_PATH)} />
      </div>
    </WorkspaceLayout>
  );
});

export default WorkspacePage;
