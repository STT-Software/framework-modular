import { Module } from '@nestjs/common';
import { AgendamientoModule, AGENDAMIENTO_MODULE_ID } from './modules/agendamiento/public';
import { AuthModule } from './modules/auth/public';
import { BusinessAccessModule } from './modules/business-access/public';
import { BusinessDashboardModule } from './modules/business-dashboard/public';
import { BusinessSetupModule } from './modules/business-setup/public';
import { BusinessesModule, isBusinessModuleAvailable } from './modules/businesses/public';
import { NectoInternalModule } from './modules/necto-internal/public';
import { OnboardingModule } from './modules/onboarding/public';
import { PedidosModule } from './modules/pedidos/public';
import { TurnosModule } from './modules/turnos/public';
import { WhatsAppModule } from './modules/whatsapp/public';
import { PlatformConfigModule } from './platform/config/config.module';
import { DatabaseModule } from './platform/database/database.module';
import { ErrorsModule } from './platform/errors/errors.module';
import { ObservabilityModule } from './platform/observability/observability.module';
import { RateLimitModule } from './platform/security/rate-limit.module';

/**
 * The whole backend: shared infrastructure (platform) plus one module per business capability.
 * A new capability is a new folder in `modules/` and one line here.
 */
@Module({
  imports: [
    // Platform: configuration, the MongoDB connection, error mapping, request limits and health.
    PlatformConfigModule,
    DatabaseModule,
    ErrorsModule,
    RateLimitModule,
    ObservabilityModule,
    // Business modules.
    AuthModule,
    OnboardingModule,
    BusinessesModule,
    BusinessAccessModule,
    BusinessSetupModule,
    BusinessDashboardModule,
    WhatsAppModule,
    TurnosModule,
    PedidosModule,
    ...(isBusinessModuleAvailable(AGENDAMIENTO_MODULE_ID) ? [AgendamientoModule] : []),
    NectoInternalModule,
  ],
})
export class AppModule {}
