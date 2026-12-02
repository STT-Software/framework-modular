import { lazy } from "react";
import type { AppModule } from "@/app/module";

/**
 * Shared email-code sign-in for business administrators and operators at
 * /business/access. The backend returns the businesses and roles they can open.
 */
export const businessAccessModule: AppModule = {
  id: "business-access",
  routes: [{ path: "/business/access", component: lazy(() => import("./pages/BusinessAccessPage")) }],
};
/** Public session store and typed errors for business modules. */
export * from "./public";
