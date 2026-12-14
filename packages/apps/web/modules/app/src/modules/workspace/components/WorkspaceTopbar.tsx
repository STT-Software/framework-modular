import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { Link, useLocation } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Breadcrumb, HomeIcon, type BreadcrumbItem } from "@/elements/ui/breadcrumb";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import {
  BaseAppHeader,
  ShellDropdown,
  ShellDropdownItem,
  ThemeToggleButton,
  ToggleAppSidebar,
} from "@/shell";
import { cn } from "@/utils";
import { initialsOf } from "../initials";
import { WorkspaceBusinessSwitcher } from "./WorkspaceBusinessSwitcher";
import { WorkspaceNotificationsDropdown } from "./WorkspaceNotificationsDropdown";
import { WorkspaceRailMark } from "./WorkspaceSidebar";
import { WorkspaceSupportDropdown } from "./WorkspaceSupportDropdown";
import { BUSINESSES_PATH, NEW_BUSINESS_PATH, PROFILE_PATH, WORKSPACE_PATH } from "../paths";

interface WorkspaceTopbarProps {
  onSignOut?: () => void;
  section: string;
  isAssistantOpen?: boolean;
  onToggleAssistant?: () => void;
}

function AssistantSparkIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
      <path d="M12 8.25v3m0 0v3m0-3h3m-3 0H9" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Workspace top navbar built with Shell's BaseAppHeader + ToggleAppSidebar + Elements Breadcrumb,
 * styled to match StockFlow's floating navbar and user account menu.
 */
export const WorkspaceTopbar = observer(
  ({ section, isAssistantOpen = false, onToggleAssistant, onSignOut = () => superAdminSessionStore.signOut() }: WorkspaceTopbarProps) => {
  const superAdmin = superAdminSessionStore.superAdmin;
  const username = superAdmin?.username ?? "Mi cuenta";
  const initials = initialsOf(superAdmin?.username);

  const breadcrumbItems: BreadcrumbItem[] =
    section === "Inicio"
      ? [
          { label: "Mi workspace", href: WORKSPACE_PATH, icon: <HomeIcon /> },
          { label: "Inicio" },
        ]
      : section === "Negocios"
        ? [
            { label: "Inicio", href: WORKSPACE_PATH, icon: <HomeIcon /> },
            { label: "Negocios" },
          ]
        : section === "Crear negocio" || section === "Editar negocio"
          ? [
              { label: "Inicio", href: WORKSPACE_PATH, icon: <HomeIcon /> },
              { label: "Negocios", href: BUSINESSES_PATH },
              { label: section },
            ]
          : [
              { label: "Inicio", href: WORKSPACE_PATH, icon: <HomeIcon /> },
              { label: section },
            ];

  return (
    <BaseAppHeader
      leftContent={
        <div className="flex items-center gap-3 min-w-0">
          <ToggleAppSidebar collapsedSlot={<WorkspaceRailMark />} />

          <WorkspaceBusinessSwitcher />

          <span
            className="hidden md:block h-5 w-px bg-gray-200/80 dark:bg-white/10 shrink-0"
            aria-hidden="true"
          />

          <Breadcrumb
            separator="chevron"
            items={breadcrumbItems}
            className="hidden md:flex items-center min-w-0"
          />
        </div>
      }
      mobileLogo={
        <Link
          className="ws-brand sm:hidden flex items-center"
          to={WORKSPACE_PATH}
          aria-label="Necto, inicio del workspace"
        >
          <NectoLogo width={116} height={17} />
        </Link>
      }
    >
      <div className="flex items-center gap-2.5 sm:gap-3">
        <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-gray-200/80 bg-gray-50/80 px-3 py-1.5 text-xs font-normal text-[#212121]/80 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#ececec]/80 shrink-0">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-ink-title dark:text-accent-300"
          >
            <path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z" stroke="currentColor" strokeWidth="1.7" />
            <path d="m8 12 3 3 5-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Superadministrador
        </span>

        <ThemeToggleButton className="h-10 w-10 sm:h-11 sm:w-11" />

        {onToggleAssistant && (
          <button
            type="button"
            onClick={onToggleAssistant}
            className={cn(
              "relative flex items-center justify-center rounded-full border transition-colors h-10 w-10 sm:h-11 sm:w-11 cursor-pointer shadow-theme-xs shrink-0",
              isAssistantOpen
                ? "border-[#ff3f1a]/45 bg-[#fff2ed] text-[#a72a12] hover:bg-[#ffe7de] dark:border-[#ff805e]/45 dark:bg-[#ff805e]/15 dark:text-[#ff987c] dark:hover:bg-[#ff805e]/20"
                : "border-gray-200/90 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white",
            )}
            title="Asistente Necto"
            aria-label={isAssistantOpen ? "Cerrar Asistente Necto" : "Abrir Asistente Necto"}
            aria-pressed={isAssistantOpen}
          >
            <AssistantSparkIcon />
          </button>
        )}

        <WorkspaceSupportDropdown />

        <WorkspaceNotificationsDropdown />

        <WorkspaceUserDropdown
          username={username}
          email={superAdmin?.email}
          initials={initials}
          onSignOut={onSignOut}
        />
      </div>
    </BaseAppHeader>
  );
  },
);

interface WorkspaceUserDropdownProps {
  username: string;
  email?: string;
  initials: string;
  onSignOut: () => void;
}

function WorkspaceUserDropdown({
  username,
  email,
  initials,
  onSignOut,
}: WorkspaceUserDropdownProps) {
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 text-gray-800 dark:text-gray-100 hover:opacity-85 transition-opacity cursor-pointer select-none"
        aria-expanded={isOpen}
        aria-label="Menú de cuenta de superadministrador"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-200 p-0.5 dark:bg-accent-500/25 shrink-0">
          <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-xs font-bold uppercase text-[#190088] dark:bg-gray-800 dark:text-white">
            {initials}
          </span>
        </span>

        <span className="hidden sm:block max-w-[130px] truncate text-sm font-bold text-[#212121] dark:text-white">
          {username}
        </span>

        <svg
          className={`hidden sm:block stroke-gray-500 dark:stroke-gray-400 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          width="16"
          height="16"
          viewBox="0 0 18 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M4.3125 8.65625L9 13.3437L13.6875 8.65625"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <ShellDropdown
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        className="absolute right-0 mt-3.5 flex w-[256px] flex-col rounded-2xl border border-gray-200/90 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-900 z-50 font-sans animate-entrada-menu"
      >
        <div className="px-2 pt-1 pb-2.5 border-b border-gray-100 dark:border-gray-800">
          <span className="block truncate text-sm font-bold text-[#190088] dark:text-white">
            {username}
          </span>
          {email && (
            <span className="mt-0.5 block truncate text-xs text-[#212121]/70 dark:text-[#ececec]/70">
              {email}
            </span>
          )}
        </div>

        <ul className="flex flex-col gap-1 py-2 border-b border-gray-100 dark:border-gray-800">
          <li>
            <ShellDropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to={WORKSPACE_PATH}
              className="flex items-center gap-2.5 px-3 py-2 font-normal text-[#212121] rounded-xl text-sm hover:bg-gray-100 hover:text-[#190088] dark:text-[#ececec] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
            >
              Inicio del workspace
            </ShellDropdownItem>
          </li>
          <li>
            <ShellDropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to={BUSINESSES_PATH}
              className="flex items-center gap-2.5 px-3 py-2 font-normal text-[#212121] rounded-xl text-sm hover:bg-gray-100 hover:text-[#190088] dark:text-[#ececec] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
            >
              Directorio de negocios
            </ShellDropdownItem>
          </li>
          <li>
            <ShellDropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to={NEW_BUSINESS_PATH}
              className="flex items-center gap-2.5 px-3 py-2 font-normal text-[#212121] rounded-xl text-sm hover:bg-gray-100 hover:text-[#190088] dark:text-[#ececec] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
            >
              Crear negocio
            </ShellDropdownItem>
          </li>
          <li>
            <ShellDropdownItem
              onItemClick={() => setIsOpen(false)}
              tag="a"
              to={PROFILE_PATH}
              className="flex items-center gap-2.5 px-3 py-2 font-normal text-[#212121] rounded-xl text-sm hover:bg-gray-100 hover:text-[#190088] dark:text-[#ececec] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
            >
              Mi perfil
            </ShellDropdownItem>
          </li>
        </ul>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onSignOut();
          }}
          className="mt-2 flex items-center gap-2.5 px-3 py-2 font-bold text-error-700 dark:text-error-400 rounded-xl text-sm hover:bg-error-50 dark:hover:bg-error-500/10 transition-colors cursor-pointer text-left"
        >
          Cerrar sesión
        </button>
      </ShellDropdown>
    </div>
  );
}

export default WorkspaceTopbar;
