import { lazy } from "react";
import type { AppModule } from "@/app/module";

const OperationPage = lazy(() => import("./operation/OperationPage"));

export const agendamientoModule: AppModule = {
  id: "agendamiento",
  routes: [
    { path: "/agendamiento/reservar/:businessId", component: lazy(() => import("./PublicBookingPage")) },
    { path: "/business/app/:businessId/agendamiento/:section?/:appointmentId?", component: OperationPage },
    { path: "/business/operator/:businessId/agendamiento/:section?/:appointmentId?", component: OperationPage },
    { path: "/business/agendamiento/:businessId/:step?", component: lazy(() => import("./AgendamientoSetupPage")) },
  ],
};

export const agendamientoSetupPath = (businessId: string, review = false) =>
  `/business/agendamiento/${businessId}${review ? "/review" : ""}`;

export const agendamientoOperationPath = (businessId: string) => `/business/app/${businessId}/agendamiento/home`;
