import { lazy } from "react";
import type { AppModule } from "@/app/module";

/**
 * Puerta pública del módulo super-admin-auth: lo único que se importa desde fuera.
 * Rutas de acceso, registro y recuperación de contraseña.
 */
export const superAdminAuthModule: AppModule = {
  id: "super-admin-auth",
  routes: [
    {
      path: "/super",
      component: lazy(() => import("./SuperAdminAuthLayout")),
      children: [
        { index: true, redirectTo: "login" },
        { path: "login", component: lazy(() => import("./pages/LoginPage")) },
        { path: "forgot-password", component: lazy(() => import("./pages/ForgotPasswordPage")) },
        { path: "register", component: lazy(() => import("./pages/RegisterPage")) },
      ],
    },
  ],
};

export const SuperAdminLoginForm = lazy(() => import("./components/SuperAdminLoginForm"));
export { superAdminSessionStore } from "./stores/superAdminSession.store";
export {
  loadProfilePreferences, saveProfilePreferences, useProfilePreferences,
  PROFILE_LANGUAGES, PROFILE_TIMEZONES, type ProfilePreferences,
} from "./profilePreferences";
export type { SuperAdmin } from "./api/superAdminAuthApi";
