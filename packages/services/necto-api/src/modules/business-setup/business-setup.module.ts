import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessesModule } from '../businesses/public';
import { TurnosModule } from '../turnos/public';
import { WhatsAppDemoController } from './api/whatsapp-demo.controller';
import { WhatsAppDemoService } from './application/whatsapp-demo.service';
import { WhatsAppDemoRepository } from './domain/whatsapp-demo.repository';
import { MongoWhatsAppDemoRepository, WhatsAppDemoRecord, WhatsAppDemoSchema } from './infrastructure/mongo-whatsapp-demo.repository';
import { BusinessSetupController } from './api/business-setup.controller';
import { BusinessScheduleReaderService } from './application/business-schedule-reader.service';
import { BusinessSetupCustomerDirectoryService } from './application/business-setup-customer-directory.service';
import { BusinessSetupOverviewService } from './application/business-setup-overview.service';
import { BusinessSetupService } from './application/business-setup.service';
import { BusinessSetupOverview } from './domain/setup-overview';
import { BusinessSetupCustomerDirectory } from './domain/business-setup-customer-directory';
import { ModuleSetupStatusRegistry } from './application/module-setup-status.registry';
import { BusinessScheduleReader } from './domain/business-schedule-reader';
import { BusinessSetupRepository } from './domain/business-setup.repository';
import { BusinessSetupRecord, BusinessSetupSchema } from './infrastructure/business-setup.schema';
import { MongoBusinessSetupRepository } from './infrastructure/mongo-business-setup.repository';

/**
 * The initial configuration of a business, done by its administrator: assigned modules, business data, opening hours, type of
 * business and review. Owns `business_setups` and the independent `business_whatsapp_demos`. The data of the business stays in `businesses` and is reached only
 * through its public contract; who may enter a business comes from `business-access`.
 */
@Module({
  imports: [
    SecurityModule,
    TimeModule,
    BusinessesModule,
    BusinessAccessModule,
    TurnosModule,
    MongooseModule.forFeature([
      { name: BusinessSetupRecord.name, schema: BusinessSetupSchema },
      { name: WhatsAppDemoRecord.name, schema: WhatsAppDemoSchema },
    ]),
  ],
  controllers: [BusinessSetupController, WhatsAppDemoController],
  providers: [
    BusinessSetupService,
    WhatsAppDemoService,
    { provide: WhatsAppDemoRepository, useClass: MongoWhatsAppDemoRepository },
    ModuleSetupStatusRegistry,
    { provide: BusinessSetupOverview, useClass: BusinessSetupOverviewService },
    { provide: BusinessSetupCustomerDirectory, useClass: BusinessSetupCustomerDirectoryService },
    { provide: BusinessScheduleReader, useClass: BusinessScheduleReaderService },
    { provide: BusinessSetupRepository, useClass: MongoBusinessSetupRepository },
  ],
  exports: [ModuleSetupStatusRegistry, BusinessScheduleReader, BusinessSetupOverview, BusinessSetupCustomerDirectory],
})
export class BusinessSetupModule {}
