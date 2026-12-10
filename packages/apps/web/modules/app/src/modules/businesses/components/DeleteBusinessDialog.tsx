import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { businessesApi } from "../api/businessesApi";
import { businessErrorMessage } from "../errors";
import type { Business } from "../types";

interface DeleteBusinessDialogProps {
  /** The business to delete, or null while the dialog is closed (same pattern as BusinessDetailDialog). */
  business: Business | null;
  onClose: () => void;
  onDeleted: (business: Business) => void;
}

/**
 * Confirmation for deleting a business (soft delete). Typing its exact name is the only thing that enables the
 * destructive button: it is what stands between a click and the business losing every access it has.
 *
 * `onDeleted` is called with the business as it was: the service answers `204` with no body, and the caller
 * removes it from the lists it already has.
 */
export function DeleteBusinessDialog({ business, onClose, onDeleted }: DeleteBusinessDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const businessId = business?.id ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (businessId) {
      // Opening, or a different business: nothing typed for the previous one may survive.
      setConfirmName("");
      setError(null);
      setBusy(false);
      if (!dialog.open) dialog.showModal();
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [businessId]);

  const trimmed = confirmName.trim();
  const matches = business !== null && trimmed === business.name.trim();
  const canDelete = matches && !busy;

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || !canDelete) return;
    setBusy(true);
    setError(null);
    try {
      await businessesApi.remove(business.id, trimmed);
      // The caller closes both dialogs; the button stays disabled meanwhile so it cannot be sent twice.
      onDeleted(business);
    } catch (failure) {
      setError(businessErrorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="bs-dialog bs-delete-dialog"
      aria-labelledby={`${baseId}-title`}
      aria-describedby={`${baseId}-impact`}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) dialogRef.current?.close();
      }}
    >
      {business && (
        <form className="bs-delete-form" onSubmit={confirm}>
          <div className="bs-delete-body">
            <h2 id={`${baseId}-title`}>Eliminar negocio</h2>
            <p className="bs-delete-lead" id={`${baseId}-impact`}>
              <strong>{business.name}</strong> desaparecerá de tu workspace y no podrás volver a abrirlo.
            </p>
            <ul className="bs-delete-impact">
              <li>
                El acceso de su responsable, <strong>{business.boss.email}</strong>, y el de todos sus operadores se bloqueará de
                inmediato.
              </li>
              <li>Los códigos de acceso pendientes quedarán revocados.</li>
              <li>Esta acción no se puede deshacer desde el workspace.</li>
            </ul>
            {business.status === "active" && (
              <p className="bs-delete-alert">
                Este negocio está activo ahora mismo: su operación se detendrá al instante.
              </p>
            )}
            <div className="bs-delete-confirm">
              <label htmlFor={`${baseId}-confirm`}>Escribe "{business.name}" para confirmar</label>
              <input
                ref={inputRef}
                id={`${baseId}-confirm`}
                type="text"
                value={confirmName}
                onChange={(event) => setConfirmName(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy}
                aria-invalid={confirmName.length > 0 && !matches}
              />
            </div>
            {error && (
              <p className="bs-error bs-delete-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="bs-delete-footer">
            <button type="button" className="ws-secondary" onClick={() => dialogRef.current?.close()} disabled={busy}>
              Cancelar
            </button>
            <button type="submit" className="bs-danger-button" disabled={!canDelete}>
              {busy ? "Eliminando…" : "Eliminar negocio"}
            </button>
          </footer>
        </form>
      )}
    </dialog>
  );
}
