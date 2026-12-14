import { lazy } from "react";
import type { AppModule } from "@/app/module";

export const nectoInternalModule: AppModule = {
  id: "necto-internal",
  routes: [{ path: "/interno/clientes/:view?", component: lazy(() => import("./InternalClientsPage")) }],
};
