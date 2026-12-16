import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/public';
import { BusinessSetupModule } from '../business-setup/public';
import { BusinessesModule } from '../businesses/public';
import { OnboardingModule } from '../onboarding/public';
import { MailModule } from '../../platform/mail/mail.module';
import { SupportAccountEmailService } from './application/support-account-email.service';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { NectoInternalController } from './api/necto-internal.controller';
import { NectoStaffGuard } from './api/necto-staff.guard';
import { ClientDashboardService } from './application/client-dashboard.service';
import { SupportBusinessActionsService } from './application/support-business-actions.service';
import { SupportCasesService } from './application/support-cases.service';
import { SupportCaseRepository } from './domain/support-case';
import { MongoSupportCaseRepository } from './infrastructure/mongo-support-case.repository';
import { SupportCaseRecord, SupportCaseSchema } from './infrastructure/support-case.schema';

@Module({
  imports: [
    MailModule, AuthModule, BusinessSetupModule, BusinessesModule, OnboardingModule, SecurityModule, TimeModule,
    MongooseModule.forFeature([{ name: SupportCaseRecord.name, schema: SupportCaseSchema }]),
  ],
  controllers: [NectoInternalController],
  providers: [
    NectoStaffGuard,
    ClientDashboardService,
    SupportBusinessActionsService,
    SupportAccountEmailService,
    SupportCasesService,
    { provide: SupportCaseRepository, useClass: MongoSupportCaseRepository },
  ],
})
export class NectoInternalModule {}
