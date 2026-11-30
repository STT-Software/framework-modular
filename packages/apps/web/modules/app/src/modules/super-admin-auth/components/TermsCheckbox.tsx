import { Link } from "react-router";
import { Checkbox } from "@/elements/form/checkbox";
import { LEGAL_PATHS } from "@/modules/legal";

interface TermsCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
}

const linkClassName = "font-bold text-[#190088] hover:underline dark:text-[#97D6DF]";

/** Casilla "Acepto los términos y condiciones", con enlace a la vista de términos. */
export function TermsCheckbox({ checked, onChange, error }: TermsCheckboxProps) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <Checkbox
          id="register-terms"
          name="acceptTerms"
          checked={checked}
          onChange={onChange}
          className="checked:bg-[#190088] dark:checked:bg-[#FF3F1A]"
        />
        <label
          htmlFor="register-terms"
          className="cursor-pointer text-[14px] font-normal leading-5 text-[#212121] dark:text-[#ECECEC]"
        >
          Acepto los{" "}
          <Link to={LEGAL_PATHS.terms} target="_blank" rel="noopener noreferrer" className={linkClassName}>
            términos y condiciones
          </Link>
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-error-500">
          {error}
        </p>
      )}
    </div>
  );
}
