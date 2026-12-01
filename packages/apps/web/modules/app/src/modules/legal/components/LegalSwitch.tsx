interface LegalSwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: "sm" | "md";
  ariaLabel?: string;
  ariaLabelledBy?: string;
}

/**
 * Accessible toggle switch styled with NECTO canonical palette (#190088, #FF3F1A, #97D6DF, #ECECEC).
 * Shows subtle check / cross track cues in "md" size (cookie preferences) and stays compact in "sm" (registration).
 */
export function LegalSwitch({
  id,
  checked,
  onChange,
  disabled = false,
  size = "md",
  ariaLabel,
  ariaLabelledBy,
}: LegalSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      data-size={size}
      data-checked={checked ? "true" : "false"}
      className="nl-switch"
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
    >
      {size === "md" && (
        <span className="nl-switch-marks" aria-hidden="true">
          <svg viewBox="0 0 12 12" className="nl-switch-mark-on">
            <path d="M2.5 6.2 5 8.6 9.6 3.6" />
          </svg>
          <svg viewBox="0 0 12 12" className="nl-switch-mark-off">
            <path d="M3.3 3.3 8.7 8.7M8.7 3.3 3.3 8.7" />
          </svg>
        </span>
      )}
      <span className="nl-switch-thumb" aria-hidden="true" />
    </button>
  );
}
