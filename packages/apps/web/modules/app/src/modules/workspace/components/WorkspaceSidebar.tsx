import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { accessErrorMessage, adminAccessStore } from "@/modules/business-access/public";
import { businessesStore, initialsOf, isOwnerAdmin } from "@/modules/businesses";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import {
  BaseAppSidebar,
  MenuItem,
  MenuSectionHeader,
  useSidebarContext,
} from "@/shell";
import { uiStore } from "@/stores";
import { cn } from "@/utils";
import { PanelToggleIcon } from "@/icons";
import { BUSINESSES_PATH, NEW_BUSINESS_PATH, PROFILE_PATH, WORKSPACE_PATH } from "../paths";

export interface WorkspaceSidebarProps {
  onSignOut?: () => void;
  businessCount: number | null;
}

const HomeOutlineIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H14.5v-5.5a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v5.5H5.5A1.5 1.5 0 0 1 4 19v-8.5Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const StoreIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 10v10h16V10M3 4h18l1 6a3 3 0 0 1-5 1 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-5-1l1-6Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M10 20v-6h5v6" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

const PlusSquareIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" stroke="currentColor" strokeWidth="1.7" />
    <path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const UserOutlineIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.7" />
    <path d="M5 20.5v-1.5a7 7 0 0 1 14 0v1.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const SignOutIcon = ({ className = "size-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ArrowUpRightIcon = ({ className = "size-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 17 17 7M9 7h8v8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SidebarSpinner = ({ className = "size-3.5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={cn("animate-spin", className)} aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 0 1 4 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

const RAIL_TOOLTIP_CLASSES =
  "hidden xl:flex pointer-events-none absolute left-[52px] items-center gap-2 whitespace-nowrap rounded-xl border border-gray-200/90 bg-white/95 dark:bg-gray-900/95 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-gray-900 dark:text-white shadow-theme-md backdrop-blur-md opacity-0 -translate-x-1 transition-all duration-150 group-hover/rail:opacity-100 group-hover/rail:translate-x-0 group-focus-visible/rail:opacity-100 group-focus-visible/rail:translate-x-0 z-50";

/**
 * The Necto N in an indigo circle, linking to the workspace home. With the sidebar collapsed it sits in the top-left
 * corner (passed to `ToggleAppSidebar` as `collapsedSlot`), where the expand button used to be.
 */
export function WorkspaceRailMark() {
  return (
    <Link
      to={WORKSPACE_PATH}
      aria-label="Necto, inicio del workspace"
      title="Inicio"
      className="flex items-center justify-center w-11 h-11 rounded-full border border-gray-200/80 bg-white shadow-theme-xs transition-transform duration-200 hover:scale-105 active:scale-95 dark:border-transparent dark:bg-[#190088] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6)] dark:[&_path[fill='#190088']]:fill-white"
    >
      <NectoLogo variant="mark" width={20} height={20} />
    </Link>
  );
}

/**
 * Workspace sidebar built on BaseAppSidebar: floating card when expanded. Collapsed it is a bare rail (no card) with two
 * floating white pills: centered in height, the expand button with the navigation; at the bottom profile and sign out.
 * The Necto N goes to the top-left corner (`WorkspaceRailMark`). The current section gets a soft circle.
 */
export const WorkspaceSidebar = observer(({ businessCount, onSignOut }: WorkspaceSidebarProps) => {
  return (
    <BaseAppSidebar
      logo={
        <Link
          className="ws-brand flex items-center"
          to={WORKSPACE_PATH}
          onClick={() => uiStore.closeMobileSidebar()}
          title="NECTO · Workspace"
          aria-label="Necto, inicio del workspace"
        >
          <NectoLogo width={144} height={21} />
        </Link>
      }
      bareRail
    >
      <WorkspaceSidebarContent businessCount={businessCount} onSignOut={onSignOut} />
    </BaseAppSidebar>
  );
});

const WorkspaceSidebarContent = observer(({ businessCount, onSignOut = () => superAdminSessionStore.signOut() }: WorkspaceSidebarProps) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isExpanded } = useSidebarContext();
  const [directError, setDirectError] = useState<string | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (superAdminSessionStore.isAuthenticated && businessesStore.switcherState === "idle") {
      void businessesStore.loadSwitcher();
    }
  }, [superAdminSessionStore.isAuthenticated, businessesStore.switcherState]);

  const signOut = () => {
    uiStore.closeMobileSidebar();
    onSignOut();
  };
  const superAdminToken = superAdminSessionStore.accessToken;
  const superAdminEmail = superAdminSessionStore.superAdmin?.email;
  const directBusinesses = businessesStore.switcherItems
    .filter((business) => isOwnerAdmin(business, superAdminEmail))
    .slice(0, 3);

  async function enterDirectBusiness(businessId: string) {
    if (!superAdminToken || adminAccessStore.enteringOwnerBusinessId) return;
    const activeToken = superAdminToken;
    setDirectError(null);
    try {
      const destination = await adminAccessStore.enterBusinessFromOwner(businessId, activeToken);
      if (mounted.current && activeToken === superAdminSessionStore.accessToken) {
        uiStore.closeMobileSidebar();
        navigate(destination);
      }
    } catch (failure) {
      if (mounted.current) setDirectError(accessErrorMessage(failure));
    }
  }

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("ws_sidebar_sections");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem("ws_sidebar_sections", JSON.stringify(next));
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  const isHomeActive = pathname === WORKSPACE_PATH;
  const isBusinessesActive =
    pathname === BUSINESSES_PATH ||
    (pathname.startsWith("/workspace/businesses/") && pathname !== NEW_BUSINESS_PATH);
  const isNewBusinessActive = pathname === NEW_BUSINESS_PATH;
  const isProfileActive = pathname === PROFILE_PATH;

  // Inside a pill: plain icons; the current section gets a soft circle (the dark circle is reserved for the N).
  const railButtonClass = (active: boolean) =>
    cn(
      "group/rail relative flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200 ease-out hover:scale-105 active:scale-95 cursor-pointer",
      active
        ? "bg-gray-100 text-gray-900 dark:bg-white/10 dark:text-white"
        : "text-gray-500 hover:text-gray-900 hover:bg-gray-50 dark:text-gray-400 dark:hover:text-white dark:hover:bg-white/5"
    );
  // Each group has its own floating white pill.
  const railPillClass =
    "flex flex-col items-center gap-2 rounded-full border border-gray-200/80 bg-white p-1.5 shadow-theme-xs dark:border-white/10 dark:bg-gray-900";

  if (!isExpanded) {
    return (
      <nav className="flex h-full flex-col items-center w-full" aria-label="Menú rápido del workspace">
        <div className={cn(railPillClass, "my-auto")}>
          <button
            type="button"
            onClick={() => uiStore.toggleSidebar()}
            aria-label="Expandir barra lateral"
            className="group/rail relative flex items-center justify-center w-10 h-10 rounded-full bg-[#ff3f1a] text-white shadow-[0_6px_14px_-6px_rgba(255,63,26,0.6)] hover:bg-[#e5351a] dark:bg-[#190088] dark:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6)] dark:hover:bg-[#17016c] transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <PanelToggleIcon filled={false} size={18} />
            <span className={RAIL_TOOLTIP_CLASSES}>Expandir menú</span>
          </button>

          <NavLink
            to={WORKSPACE_PATH}
            end
            aria-label="Inicio"
            className={() => railButtonClass(isHomeActive)}
          >
            <HomeOutlineIcon className="h-5 w-5" />
            <span className={RAIL_TOOLTIP_CLASSES}>Inicio</span>
          </NavLink>

          <NavLink
            to={BUSINESSES_PATH}
            end
            aria-label={businessCount !== null ? `Negocios (${businessCount})` : "Negocios"}
            className={() => railButtonClass(isBusinessesActive)}
          >
            <StoreIcon className="h-5 w-5" />
            {businessCount !== null && businessCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF3F1A] ring-1.5 ring-white dark:ring-gray-900" />
              </span>
            )}
            <span className={RAIL_TOOLTIP_CLASSES}>
              <span>Negocios</span>
              {businessCount !== null && (
                <span className="rounded-md bg-gray-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-gray-600 dark:text-gray-300">
                  {businessCount}
                </span>
              )}
            </span>
          </NavLink>

          <NavLink to={NEW_BUSINESS_PATH} aria-label="Crear negocio" className={() => railButtonClass(isNewBusinessActive)}>
            <PlusSquareIcon className="h-5 w-5" />
            <span className={RAIL_TOOLTIP_CLASSES}>Crear negocio</span>
          </NavLink>
        </div>

        <div className={railPillClass}>
          <NavLink to={PROFILE_PATH} aria-label="Mi perfil" className={() => railButtonClass(isProfileActive)}>
            <UserOutlineIcon className="h-5 w-5" />
            <span className={RAIL_TOOLTIP_CLASSES}>Mi perfil</span>
          </NavLink>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            className="group/rail relative flex items-center justify-center w-10 h-10 rounded-full text-error-700 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10 transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <SignOutIcon className="h-5 w-5" />
            <span className={RAIL_TOOLTIP_CLASSES}>Cerrar sesión</span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="flex flex-col flex-1" aria-label="Menú principal del workspace">
      {/* Space card matching StockFlow elevated surface */}
      <div className="mb-5 flex items-center gap-3 rounded-2xl border border-gray-200/80 bg-gray-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200/80 bg-white dark:border-white/10 dark:bg-gray-800"
          aria-hidden="true"
        >
          <NectoLogo variant="mark" width={18} height={18} />
        </span>
        <div className="min-w-0">
          <strong className="block truncate text-sm font-semibold text-gray-900 dark:text-white leading-tight">
            Mi workspace
          </strong>
          <span className="block truncate text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Tu espacio en Necto
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <MenuSectionHeader
            title="General"
            collapsible
            isCollapsed={Boolean(collapsedSections.general)}
            onToggle={() => toggleSection("general")}
          />
          <div
            className={`transition-all duration-200 ease-in-out overflow-hidden ${
              collapsedSections.general ? "max-h-0 opacity-0" : "max-h-96 opacity-100"
            }`}
          >
            <ul className="flex flex-col gap-1" onClick={() => uiStore.closeMobileSidebar()}>
              <MenuItem
                icon={<HomeOutlineIcon />}
                name="Inicio"
                path={WORKSPACE_PATH}
                isActive={() => isHomeActive}
              />
              <MenuItem
                icon={<StoreIcon />}
                name="Negocios"
                path={BUSINESSES_PATH}
                isActive={() => isBusinessesActive}
                cuenta={businessCount}
              />
              <MenuItem
                icon={<PlusSquareIcon />}
                name="Crear negocio"
                path={NEW_BUSINESS_PATH}
                isActive={() => isNewBusinessActive}
              />
            </ul>
          </div>
        </div>

        {superAdminToken && directBusinesses.length > 0 && (
          <div>
            <MenuSectionHeader
              title="Acceso directo"
              collapsible
              isCollapsed={Boolean(collapsedSections.directAccess)}
              onToggle={() => toggleSection("directAccess")}
            />
            <div
              className={`transition-all duration-200 ease-in-out overflow-hidden ${
                collapsedSections.directAccess ? "max-h-0 opacity-0" : "max-h-96 opacity-100"
              }`}
            >
              <ul className="flex flex-col gap-1">
                {directBusinesses.map((business) => {
                  const isOpening = adminAccessStore.enteringOwnerBusinessId === business.id;
                  const isBusy = Boolean(adminAccessStore.enteringOwnerBusinessId);
                  return (
                    <li key={business.id}>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void enterDirectBusiness(business.id)}
                        aria-label={`Abrir ${business.name}`}
                        className="menu-item menu-item-inactive group w-full text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary-600/10 text-[10px] font-semibold text-secondary-600 dark:bg-white/10 dark:text-accent-300"
                        >
                          {initialsOf(business.name)}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{business.name}</span>
                        {isOpening ? (
                          <SidebarSpinner className="size-3.5 shrink-0 text-secondary-600 dark:text-accent-300" />
                        ) : (
                          <ArrowUpRightIcon className="size-3.5 shrink-0 text-gray-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-secondary-600 dark:text-gray-500 dark:group-hover:text-accent-300" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {directError && (
                <div
                  role="alert"
                  className="mt-2 flex items-start justify-between gap-2 rounded-xl border border-error-200 bg-error-50 px-2.5 py-2 text-[11px] leading-snug text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400"
                >
                  <span>{directError}</span>
                  <button
                    type="button"
                    onClick={() => setDirectError(null)}
                    aria-label="Cerrar aviso"
                    className="shrink-0 rounded p-0.5 text-current opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <MenuSectionHeader
            title="Cuenta"
            collapsible
            isCollapsed={Boolean(collapsedSections.cuenta)}
            onToggle={() => toggleSection("cuenta")}
          />
          <div
            className={`transition-all duration-200 ease-in-out overflow-hidden ${
              collapsedSections.cuenta ? "max-h-0 opacity-0" : "max-h-96 opacity-100"
            }`}
          >
            <ul className="flex flex-col gap-1" onClick={() => uiStore.closeMobileSidebar()}>
              <MenuItem
                icon={<UserOutlineIcon />}
                name="Mi perfil"
                path={PROFILE_PATH}
                isActive={() => isProfileActive}
              />
            </ul>
          </div>
        </div>
      </div>

      {/* Brand identity motif & sign-out pinned at bottom */}
      <div className="mt-auto pt-6 pb-5">
        <div className="ws-sidebar-bottom">
          <div className="ws-sidebar-motif" aria-hidden="true">
            <span />
            <i />
            <b />
          </div>
          <p>
            Todo empieza con
            <br />
            una buena conexión.
          </p>
          <span>Necto · Grow together</span>
        </div>

        <div className="mt-4 border-t border-gray-200/70 dark:border-white/5 pt-3">
          <button
            type="button"
            onClick={signOut}
            className="menu-item group text-error-700 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10 cursor-pointer"
          >
            <span className="menu-item-icon-size text-error-700 dark:text-error-400">
              <SignOutIcon />
            </span>
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    </nav>
  );
});

export default WorkspaceSidebar;
