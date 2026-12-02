import { Routes, Route, Navigate } from "react-router";
import { AppShell } from "@/app/AppShell";
import { renderModuleRoutes } from "@/app/ModuleRoutes";
import { RequireOnboardingCompleted } from "@/app/RequireOnboardingCompleted";
import { RequireSuperAdmin } from "@/app/RequireSuperAdmin";
import { modules } from "@/app/modules";
import { CookieConsentBanner } from "@/modules/legal";

/**
 * Composes routes registered in modules.ts. ModuleRoutes renders lazy route
 * components inside a ModuleBoundary. The SuperAdmin guards protect onboarding
 * and workspace routes according to the module flags. Business routes use their
 * own business-access session and authorization.
 *
 * @kgId d91162d0d213
 */
export default function App() {
  return (
    <>
      <Routes>
        {/* ════════════════════════════════════════════════════════════════════
            RUTAS CON SHELL
            Páginas que comparten el layout AppShell (sidebar + header)
            ════════════════════════════════════════════════════════════════════ */}
        <Route element={<RequireSuperAdmin />}>
          <Route element={<AppShell />}>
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
          {/* "/" no tiene pantalla propia: la persona entra por su workspace */}
          <Route path="/" element={<Navigate to="/workspace" replace />} />
          {renderModuleRoutes(
            modules.filter((module) => module.requiresSuperAdmin && !module.requiresOnboardingCompleted),
          )}
          {/* Módulos que además exigen el perfil de onboarding completo (por ejemplo, el workspace) */}
          <Route element={<RequireOnboardingCompleted />}>
            {renderModuleRoutes(modules.filter((module) => module.requiresOnboardingCompleted))}
          </Route>
        </Route>
        {/* Cualquier otra URL vuelve a "/", que sin sesión lleva al login y con sesión al workspace */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <CookieConsentBanner />
    </>
  );
}
