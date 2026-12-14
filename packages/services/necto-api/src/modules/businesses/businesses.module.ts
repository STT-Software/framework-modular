import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventsModule } from '../../platform/events/events.module';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessesController } from './api/businesses.controller';
import { AdministeredBusinessProfilesService } from './application/administered-business-profiles.service';
import { BusinessDirectoryService, BusinessModuleAccessService } from './application/business-directory.service';
import { BusinessService } from './application/business.service';
import { BusinessSupportOperationsService } from './application/business-support-operations.service';
import { BusinessCustomerDirectory } from './domain/business-customer-directory';
import { BusinessDirectory, BusinessModuleAccess } from './domain/business-directory';
import { AdministeredBusinessProfiles } from './domain/business-profile-editing';
import { BusinessSupportOperations } from './domain/business-support-operations';
import { BusinessRepository } from './domain/business.repository';
import { BusinessRecord, BusinessSchema } from './infrastructure/business.schema';
import { MongoBusinessCustomerDirectory } from './infrastructure/mongo-business-customer-directory';
import { MongoBusinessRepository } from './infrastructure/mongo-business.repository';

/** The businesses of each super admin, their enabled functionalities and their boss. Owns the `businesses` collection. */
@Module({
  imports: [
    SecurityModule,
    EventsModule,
    TimeModule,
    MongooseModule.forFeature([{ name: BusinessRecord.name, schema: BusinessSchema }]),
  ],
  controllers: [BusinessesController],
  providers: [
    BusinessService,
    { provide: BusinessRepository, useClass: MongoBusinessRepository },
    { provide: BusinessCustomerDirectory, useClass: MongoBusinessCustomerDirectory },
    { provide: BusinessSupportOperations, useClass: BusinessSupportOperationsService },
    { provide: BusinessDirectory, useClass: BusinessDirectoryService },
    { provide: BusinessModuleAccess, useClass: BusinessModuleAccessService },
    { provide: AdministeredBusinessProfiles, useClass: AdministeredBusinessProfilesService },
  ],
  exports: [BusinessDirectory, BusinessModuleAccess, AdministeredBusinessProfiles, BusinessCustomerDirectory, BusinessSupportOperations],
})
export class BusinessesModule {}
