import { lazy } from "react";
import type { AppModule } from "@/app/module";
import { LEGAL_PATHS } from "./paths";

export { CookieConsentBanner } from "./components/CookieConsentBanner";
export { LegalCenterLink } from "./components/LegalCenterLink";
export { LegalSwitch } from "./components/LegalSwitch";
export { TermsAcceptanceModal } from "./components/TermsAcceptanceModal";
export { LEGAL_PATHS } from "./paths";
export { cookieConsentStore } from "./stores/cookieConsent.store";

const LegalPage = lazy(() => import("./pages/LegalPage"));

export const legalModule: AppModule = {
  id: "legal",
  routes: [
    ...Object.values(LEGAL_PATHS).map((path) => ({ path, component: LegalPage })),
    { path: "/legal", redirectTo: LEGAL_PATHS.terms },
  ],
};
