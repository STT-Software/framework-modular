import { lazy } from "react";
import type { AppModule } from "@/app/module";

export const landingModule: AppModule = {
  id: "landing",
  routes: [{ path: "/", component: lazy(() => import("./LandingPage")) }],
};
