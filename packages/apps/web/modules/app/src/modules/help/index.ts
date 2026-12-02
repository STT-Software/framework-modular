import { lazy } from "react";
import type { AppModule } from "@/app/module";
import { HELP_FAQS_PATH, HELP_PATH } from "./paths";

export { HELP_FAQS_PATH, HELP_PATH } from "./paths";

const HelpPage = lazy(() => import("./pages/HelpPage"));
const HelpFaqsPage = lazy(() => import("./pages/HelpFaqsPage"));

export const helpModule: AppModule = {
  id: "help",
  routes: [
    { path: HELP_PATH, component: HelpPage },
    { path: HELP_FAQS_PATH, component: HelpFaqsPage },
    { path: `${HELP_FAQS_PATH}/:categorySlug`, component: HelpFaqsPage },
    { path: "/soporte", redirectTo: HELP_PATH },
  ],
};
