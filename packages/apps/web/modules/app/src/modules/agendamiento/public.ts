import { lazy } from "react";
import type { AppModule } from "@/app/module";

export const agendamientoModule: AppModule = {
  id: "agendamiento",
  routes: [
    { path: "/business/agendamiento/:businessId/:step?", component: lazy(() => import("./AgendamientoSetupPage")) },
  ],
};

export const agendamientoSetupPath = (businessId: string, review = false) =>
  `/business/agendamiento/${businessId}${review ? "/review" : ""}`;
