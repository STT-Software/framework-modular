import { useState } from "react";
import { LegalSwitch, TermsAcceptanceModal } from "@/modules/legal";

interface TermsCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
}

const triggerClassName =
  "inline cursor-pointer border-0 bg-transparent p-0 font-bold text-[#190088] underline-offset-2 hover:underline dark:text-[#97D6DF]";

/**
 * Switch de aceptación de términos en el registro:
 * - Si aún no están aceptados, activar el switch o pulsar el texto abre el modal para leer y aceptar al final.
 * - Al aceptar en el modal, el switch se marca automáticamente; si ya está activo, permite desmarcarlo.
 */
export function TermsCheckbox({ checked, onChange, error }: TermsCheckboxProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const handleSwitchChange = (next: boolean) => {
    if (next) {
      setModalOpen(true);
      return;
    }
    onChange(false);
  };

  const handleOpenModal = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setModalOpen(true);
  };

  const handleAccept = () => {
    onChange(true);
    setModalOpen(false);
  };

  const handleReject = () => {
    onChange(false);
    setModalOpen(false);
  };

  return (
    <div>
      <div className="flex items-center gap-3">
        <LegalSwitch
          id="register-terms"
          size="sm"
          checked={checked}
          onChange={handleSwitchChange}
          ariaLabel="Acepto los términos y condiciones"
        />
        <span className="text-[14px] font-normal leading-5 text-[#212121] dark:text-[#ECECEC]">
          Acepto los{" "}
          <button type="button" className={triggerClassName} onClick={handleOpenModal}>
            términos y condiciones
          </button>
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-error-500">
          {error}
        </p>
      )}
      <TermsAcceptanceModal
        open={modalOpen}
        onAccept={handleAccept}
        onReject={handleReject}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
