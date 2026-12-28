import { lazy } from "react";
import type { AppModule } from "@/app/module";
import { loadOnboardingPage, loadReadyPage, loadSourceStepPage } from "./pages/loaders";
import { READY_STEP_PATH, SOURCE_STEP_PATH } from "./paths";

/** The old phone URL remains protected and leads to the optional question, just like a new sign-up. */
export const onboardingModule: AppModule = {
  id: "onboarding",
  requiresSuperAdmin: true,
  routes: [
    { path: "/welcome", component: lazy(loadOnboardingPage) },
    { path: "/welcome/phone", redirectTo: SOURCE_STEP_PATH },
    { path: SOURCE_STEP_PATH, component: lazy(loadSourceStepPage) },
    { path: READY_STEP_PATH, component: lazy(loadReadyPage) },
  ],
};

// Para quien necesite saber si el perfil está completo (la app, antes de abrir el workspace) y a qué paso llevarlo.
export { onboardingProfileStore } from "./stores/onboardingProfile.store";
export { nextOnboardingPath } from "./flow";
export { checkPhone, COUNTRIES, splitPhone } from "./phone";
export { phoneFieldError, serviceErrorMessage } from "./serviceErrors";
export { SOURCE_OPTIONS } from "./sources";
