import { lazy } from "react";
import type { AppModule } from "@/app/module";

/**
 * Puerta pública del módulo business-setup (frontend): lo único que se importa desde fuera.
 * Rutas públicas para la app (la sesión es la del administrador, de business-access, que se verifica en el servidor):
 *   /business/setup                         entrada: abre el negocio o vuelve al acceso
 *   /business/setup/:businessId             los módulos asignados
 *   /business/setup/:businessId/:step       data | schedule | category | review | integrations
 *   /business/setup/:businessId/integrations/whatsapp
 */
const BusinessSetupPage = lazy(() => import("./pages/BusinessSetupPage"));

export const businessSetupModule: AppModule = {
  id: "business-setup",
  routes: [
    { path: "/business/setup/:businessId?/:step?", component: BusinessSetupPage },
    { path: "/business/setup/:businessId/integrations/whatsapp", component: BusinessSetupPage },
  ],
};
