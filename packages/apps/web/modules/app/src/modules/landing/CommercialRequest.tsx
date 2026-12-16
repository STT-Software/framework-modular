import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRightIcon, DocumentDuplicateIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router";
import Button from "@/elements/ui/button/Button";
import { HELP_PATH } from "@/modules/help";
import { commercialEmail, getCommercialMailto, type CommercialDraft } from "./commercialData";

type CommercialRequestProps = {
  draft: CommercialDraft | null;
  label: string;
  disabledLabel?: string;
  sessionNote?: boolean;
};

export function CommercialRequest({ draft, label, disabledLabel = label, sessionNote }: CommercialRequestProps) {
  const draftId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const draftText = draft ? `${draft.subject}\r\n\r\n${draft.body}` : "";
  const [copy, setCopy] = useState<{ draft: string; result: "copied" | "manual" }>();
  const copyResult = copy?.draft === draftText ? copy.result : undefined;

  useEffect(() => {
    if (copyResult === "manual") {
      textareaRef.current?.focus();
      textareaRef.current?.select();
    }
  }, [copyResult]);

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopy({ draft: draftText, result: "copied" });
    } catch {
      setCopy({ draft: draftText, result: "manual" });
    }
  }

  return (
    <div className="nl-request">
      <div className="nl-request-actions">
        {draft ? (
          <a className="nl-commercial-button" href={getCommercialMailto(draft)}>
            {label} <ArrowUpRightIcon aria-hidden="true" />
          </a>
        ) : (
          <Button className="nl-commercial-button" disabled>{disabledLabel}</Button>
        )}
        {draft && <Button
          variant="outline"
          className="nl-commercial-button nl-commercial-button-secondary"
          startIcon={<DocumentDuplicateIcon aria-hidden="true" />}
          onClick={copyRequest}
        >
          Copiar solicitud
        </Button>}
      </div>
      {sessionNote && <p className="nl-request-help">Se abrirá tu aplicación de correo. Configuración temporal, solo en esta sesión.</p>}
      {draft && !commercialEmail && (
        <p className="nl-request-help">
          El correo comercial está por confirmar. Puedes copiar la solicitud o visitar el{" "}
          <Link to={HELP_PATH}>Centro de ayuda oficial</Link>.
        </p>
      )}
      <p className="nl-commercial-copy-status" role="status">
        {copyResult === "copied" && "Solicitud copiada."}
        {copyResult === "manual" && "Selecciona y copia el borrador."}
      </p>
      {copyResult === "manual" && (
        <div className="nl-request-draft">
          <label htmlFor={draftId}>Borrador de la solicitud</label>
          <textarea id={draftId} ref={textareaRef} value={draftText} readOnly rows={6} />
        </div>
      )}
    </div>
  );
}
