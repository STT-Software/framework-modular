import { isModuleAvailable } from "@/config/moduleAvailability";
import type { AppModule } from "@/app/module";
import { accessEntryModule } from "@/modules/access-entry";
import { agendamientoModule } from "@/modules/agendamiento/public";
import { businessAccessModule } from "@/modules/business-access";
import { businessDashboardModule } from "@/modules/business-dashboard";
import { businessSetupModule } from "@/modules/business-setup";
import { helpModule } from "@/modules/help";
import { landingModule } from "@/modules/landing";
import { legalModule } from "@/modules/legal";
import { nectoInternalModule } from "@/modules/necto-internal";
import { onboardingModule } from "@/modules/onboarding";
import { ordersConfigModule } from "@/modules/orders-config/public";
import { superAdminAuthModule } from "@/modules/super-admin-auth";
import { turnosModule } from "@/modules/turnos";
import { workspaceModule } from "@/modules/workspace";

/** Módulos registrados. Para agregar uno: importarlo aquí y sumarlo a la lista. */
export const modules: AppModule[] = [
  landingModule,
  accessEntryModule,
  superAdminAuthModule,
  nectoInternalModule,
  onboardingModule,
  workspaceModule,
  businessAccessModule,
  businessSetupModule,
  businessDashboardModule,
  turnosModule,
  ...(isModuleAvailable("agendamiento") ? [agendamientoModule] : []),
  ordersConfigModule,
  legalModule,
  helpModule,
];
