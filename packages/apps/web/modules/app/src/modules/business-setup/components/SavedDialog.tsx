import { useEffect, useRef } from "react";
import { Button } from "@/elements/ui/button";

function CheckCircleIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Confirmation modal shown after saving the business base setup, guiding the user back to modules.
 */
export function SavedDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="bs-saved-dialog"
      aria-labelledby="no-saved-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="bs-saved-inner">
        <div className="bs-saved-icon" aria-hidden="true">
          <CheckCircleIcon />
        </div>

        <span className="bs-saved-eyebrow">CONFIGURACIÓN BASE GUARDADA</span>
        <h2 id="no-saved-title" className="bs-saved-title">
          La base de tu negocio está lista
        </h2>
        <p className="bs-saved-desc">
          Guardaste los datos, el horario y la categoría de tu negocio. Ahora puedes revisar tus
          módulos y continuar con su configuración.
        </p>

        <Button
          variant="primary"
          className="bs-btn-primary bs-saved-cta"
          endIcon={<ArrowRightIcon />}
          onClick={onClose}
        >
          Ver mis módulos
        </Button>
      </div>
    </dialog>
  );
}
