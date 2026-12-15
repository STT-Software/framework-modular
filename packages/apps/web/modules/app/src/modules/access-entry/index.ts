import { lazy } from "react";
import type { AppModule } from "@/app/module";

export const ACCESS_ENTRY_PATH = "/acceso";

export const accessEntryModule: AppModule = {
  id: "access-entry",
  routes: [{ path: ACCESS_ENTRY_PATH, component: lazy(() => import("./pages/AccessEntryPage")) }],
};
