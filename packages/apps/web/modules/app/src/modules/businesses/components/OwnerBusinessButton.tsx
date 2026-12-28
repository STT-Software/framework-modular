import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/elements/ui/button";
import { accessErrorMessage, adminAccessStore } from "@/modules/business-access/public";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { cn } from "@/utils";
import { isOwnerAdmin } from "../ownerAccess";
import type { Business } from "../types";

export interface OwnerBusinessButtonProps {
  business: Business;
  variant?: "primary" | "outline" | "ghost";
  size?: "sm" | "md" | "icon";
  className?: string;
  label?: string;
  compact?: boolean;
  iconOnly?: boolean;
  onError?: (message: string) => void;
  onOpened?: () => void;
  /** Optional internal route to open after the server grants the owner an administrator session. */
  destinationPath?: string;
}

function ArrowUpRightIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M7 17 17 7M9 7h8v8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CompactSpinner() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 0 1 4 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

/** Direct 1-click button that opens an active owned business as administrator without OTP. */
export const OwnerBusinessButton = observer(function OwnerBusinessButton({
  business,
  variant = "outline",
  size = "sm",
  className,
  label = "Abrir negocio",
  compact = false,
  iconOnly = false,
  onError,
  onOpened,
  destinationPath,
}: OwnerBusinessButtonProps) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const token = superAdminSessionStore.accessToken;
  if (!token || !isOwnerAdmin(business, superAdminSessionStore.superAdmin?.email)) return null;

  const pending = adminAccessStore.enteringOwnerBusinessId;
  const isOpening = pending === business.id;
  const isDisabled = Boolean(pending);

  async function enter(ownerToken: string) {
    if (onError) onError("");
    else setError("");
    try {
      const destination = await adminAccessStore.enterBusinessFromOwner(business.id, ownerToken);
      if (mounted.current && ownerToken === superAdminSessionStore.accessToken) {
        onOpened?.();
        navigate(destinationPath ?? destination);
      }
    } catch (failure) {
      const message = accessErrorMessage(failure);
      if (mounted.current) {
        if (onError) onError(message);
        else setError(message);
      }
    }
  }

  if (iconOnly) {
    const iconButton = (
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={isDisabled}
        onClick={() => void enter(token)}
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-secondary-600 transition-colors hover:bg-secondary-600/10 hover:text-secondary-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-accent-300 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer",
          className,
        )}
      >
        {isOpening ? <CompactSpinner /> : <ArrowUpRightIcon size={14} />}
      </button>
    );
    if (onError) return iconButton;
    return (
      <span className="inline-flex min-w-0 flex-col items-start gap-1">
        {iconButton}
        {error && (
          <span className="text-xs leading-snug text-error-700 dark:text-error-400" role="alert">
            {error}
          </span>
        )}
      </span>
    );
  }

  const button = (
    <Button
      variant={variant}
      size={size}
      loading={isOpening}
      disabled={isDisabled}
      endIcon={<ArrowUpRightIcon size={14} />}
      className={cn(
        compact && "h-auto rounded-full px-3 py-1 text-xs font-bold",
        className,
      )}
      onClick={() => void enter(token)}
    >
      {isOpening ? "Abriendo…" : label}
    </Button>
  );

  if (onError) return button;

  return (
    <span className="inline-flex min-w-0 flex-col items-start gap-1.5">
      {button}
      {error && (
        <span className="text-xs leading-snug text-error-700 dark:text-error-400" role="alert">
          {error}
        </span>
      )}
    </span>
  );
});
