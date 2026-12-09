import { Button } from "@/elements/ui/button";

const EMPTY_STATE_IMAGE = "/images/workspace-home/create-business.jpg";

interface BusinessEmptyStateProps {
  onCreate: () => void;
}

/**
 * Empty state for the business directory when the workspace has no businesses yet.
 * Displays the cohesive Necto 3D studio visual alongside a clear call to create the first business.
 */
export function BusinessEmptyState({ onCreate }: BusinessEmptyStateProps) {
  return (
    <div className="ws-empty">
      <div className="ws-empty-inner">
        <div className="ws-empty-media" aria-hidden="true">
          <img
            src={EMPTY_STATE_IMAGE}
            alt=""
            className="ws-empty-image"
            loading="eager"
            decoding="async"
          />
        </div>

        <div className="ws-empty-copy">
          <span className="ws-empty-eyebrow">PRIMER PASO</span>
          <h3>Crea tu primer negocio</h3>
          <p>
            Registra los datos generales, activa sus módulos operativos y asigna al responsable en pocos minutos.
          </p>
          <Button variant="primary" className="ws-primary" onClick={onCreate}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
            Crear negocio
          </Button>
          <span className="ws-empty-footnote">
            Cada negocio tendrá su propio espacio y accesos independientes.
          </span>
        </div>
      </div>
    </div>
  );
}
