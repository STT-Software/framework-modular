import { lazy } from "react";
import type { AppModule } from "@/app/module";

export const accessEntryModule: AppModule = {
  id: "access-entry",
  routes: [{ path: "/", component: lazy(() => import("./pages/AccessEntryPage")) }],
};
