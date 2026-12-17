import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, RouterProvider, useMatch } from "react-router";
import { lazy } from "react";
import { ModuleBoundary } from "./ModuleBoundary";
import { renderModuleRoutes } from "@/app/ModuleRoutes";
import { RequireSuperAdmin } from "@/app/RequireSuperAdmin";
import { modules } from "@/app/modules";
import { ACCESS_ENTRY_PATH } from "@/modules/access-entry";
import { CookieConsentBanner, cookieConsentStore } from "@/modules/legal";
import { ROOM_DISPLAY_PATH } from "@/modules/turnos";

function ConsentNotice() {
  const room = useMatch(ROOM_DISPLAY_PATH);
  // Keep the first consent decision, but do not repeat the QA prompt on a waiting-room monitor.
  return room && cookieConsentStore.hasDecisionForCurrentVersion ? null : <CookieConsentBanner />;
}

export const AppShell = lazy(() => import("./AppShell").then(({ AppShell }) => ({ default: AppShell })));
const RequireOnboardingCompleted = lazy(() =>
  import("./RequireOnboardingCompleted").then(({ RequireOnboardingCompleted }) => ({ default: RequireOnboardingCompleted })),
);

/**
 * Composes routes registered in modules.ts. ModuleRoutes renders lazy route
 * components inside a ModuleBoundary. The SuperAdmin guards protect onboarding
 * and workspace routes according to the module flags. Business routes use their
 * own business-access session and authorization.
 *
 * @kgId d91162d0d213
 */
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={
      <>
        <Outlet />
        <ConsentNotice />
      </>
    }>
      {/* ════════════════════════════════════════════════════════════════════
          RUTAS CON SHELL
          Páginas que comparten el layout AppShell (sidebar + header)
          ════════════════════════════════════════════════════════════════════ */}
      <Route element={<RequireSuperAdmin />}>
        <Route element={<ModuleBoundary moduleId="shell"><AppShell /></ModuleBoundary>}>
          {/* Agregar tus rutas aquí */}
        </Route>
      </Route>

      {/* ════════════════════════════════════════════════════════════════════
          RUTAS STANDALONE
          Páginas sin shell - tienen su propio layout completo
          Ejemplo: <Route path="/login" element={<LoginPage />} />
          ════════════════════════════════════════════════════════════════════ */}
      {/* Rutas de los módulos (cada una dentro de su ModuleBoundary) */}
      {renderModuleRoutes(modules.filter((module) => !module.requiresSuperAdmin))}
      {/* Módulos sin shell que exigen sesión (por ejemplo, la bienvenida) */}
      <Route element={<RequireSuperAdmin />}>
        {renderModuleRoutes(
          modules.filter((module) => module.requiresSuperAdmin && !module.requiresOnboardingCompleted),
        )}
        {/* Módulos que además exigen el perfil de onboarding completo (por ejemplo, el workspace) */}
        <Route element={<ModuleBoundary moduleId="onboarding"><RequireOnboardingCompleted /></ModuleBoundary>}>
          {renderModuleRoutes(modules.filter((module) => module.requiresOnboardingCompleted))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={ACCESS_ENTRY_PATH} replace />} />
    </Route>,
  ),
);

export default function App() {
  return <RouterProvider router={router} />;
}
