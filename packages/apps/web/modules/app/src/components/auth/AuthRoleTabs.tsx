import { Link } from "react-router";
import "./auth-role-tabs.css";

export type AuthAccessRole = "owner" | "business";

const ACCESS_ENTRY_PATH = "/";
const OWNER_PATH = "/super/login";
const BUSINESS_PATH = "/business/access";

const ROLE_COPY: Record<AuthAccessRole, string> = {
  owner: "Gestiona tus negocios y tu cuenta con usuario y contraseña.",
  business: "Accede a tu negocio como administrador u operador con un código por correo.",
};

interface AuthRoleTabsProps {
  active: AuthAccessRole;
  className?: string;
}

/**
 * Shared route-switching tabs for the two independent sign-in screens:
 * - Dueño -> /super/login (SuperAdminAuthLayout + password auth)
 * - Admin / Operador -> /business/access (BusinessAccessPage + OTP auth + BrandScenes)
 *
 * Each screen keeps its own module, store, form, and brand panel completely independent.
 */
export function AuthRoleTabs({ active, className = "" }: AuthRoleTabsProps) {
  return (
    <div className={`auth-role-switch${className ? ` ${className}` : ""}`}>
      <nav className="auth-role-tabs" aria-label="Tipo de acceso">
        <Link
          to={OWNER_PATH}
          className={`auth-role-tab${active === "owner" ? " is-active" : ""}`}
          aria-current={active === "owner" ? "page" : undefined}
        >
          <span>Dueño</span>
          {active === "owner" && (
            <span className="auth-role-tab-indicator is-from-right" aria-hidden="true" />
          )}
        </Link>
        <Link
          to={BUSINESS_PATH}
          className={`auth-role-tab${active === "business" ? " is-active" : ""}`}
          aria-current={active === "business" ? "page" : undefined}
        >
          <span>Admin / Operador</span>
          {active === "business" && (
            <span className="auth-role-tab-indicator is-from-left" aria-hidden="true" />
          )}
        </Link>
      </nav>
      <p className="auth-role-hint">{ROLE_COPY[active]}</p>
    </div>
  );
}

interface RoleGuideLinkProps {
  className?: string;
}

/** Direct link back to `/` where all three roles are explained side by side. */
export function RoleGuideTrigger({ className = "" }: RoleGuideLinkProps) {
  return (
    <Link
      to={ACCESS_ENTRY_PATH}
      className={`auth-role-guide-trigger${className ? ` ${className}` : ""}`}
    >
      ¿Qué rol elijo?
    </Link>
  );
}
