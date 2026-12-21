import type { ReactNode } from "react";
import { Button } from "@/elements/ui/button";
import "../styles/auth-submit.css";

interface SubmitButtonProps {
  children: ReactNode;
  loading?: boolean;
  disabled?: boolean;
}

/** Botón principal de los formularios: Button de Elements con el acabado Necto. */
export function SubmitButton({ children, loading = false, disabled }: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      loading={loading}
      disabled={disabled}
      className="sa-submit group flex min-h-[48px] w-full gap-3 rounded-[9px] bg-[#FF3F1A] text-[14px] font-bold text-[#212121] shadow-none hover:bg-[#ff5c3a] disabled:bg-[#FF3F1A]/45 dark:bg-[#FF3F1A] dark:text-[#212121] dark:hover:bg-[#ff5c3a] dark:disabled:bg-[#FF3F1A]/45"
      endIcon={
        <svg
          className="sa-arrow"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 12h14m-5-5 5 5-5 5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      }
    >
      {children}
    </Button>
  );
}
