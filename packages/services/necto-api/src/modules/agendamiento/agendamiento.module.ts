import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessSetupModule } from '../business-setup/public';
import { BusinessesModule } from '../businesses/public';
import { AgendamientoController } from './api/configuration.controller';
import { AgendamientoConfigurationService } from './application/configuration.service';
import { AgendamientoRepository } from './domain/configuration.repository';
import {
  AgendamientoConfigurationRecord, AgendamientoConfigurationSchema, MongoAgendamientoRepository,
} from './infrastructure/mongo-configuration.repository';

@Module({
  imports: [
    SecurityModule, TimeModule, BusinessAccessModule, BusinessesModule, BusinessSetupModule,
    MongooseModule.forFeature([{ name: AgendamientoConfigurationRecord.name, schema: AgendamientoConfigurationSchema }]),
  ],
  controllers: [AgendamientoController],
  providers: [
    { provide: AgendamientoRepository, useClass: MongoAgendamientoRepository },
    AgendamientoConfigurationService,
  ],
})
export class AgendamientoModule {}
