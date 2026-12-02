import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessSetupModule } from '../business-setup/public';
import { BusinessesModule } from '../businesses/public';
import { AgendamientoOperationController } from './api/operation.controller';
import { AgendamientoWrites } from './application/agendamiento-writes';
import { AgendamientoOperationService } from './application/operation.service';
import { AgendamientoOperatorAccessSource } from './application/operator-access.source';
import { AppointmentRepository } from './domain/appointment.repository';
import { AppointmentRecord, AppointmentSchema, MongoAppointmentRepository } from './infrastructure/mongo-appointment.repository';
import { AgendamientoController } from './api/configuration.controller';
import { AgendamientoConfigurationService } from './application/configuration.service';
import { AgendamientoRepository } from './domain/configuration.repository';
import {
  AgendamientoConfigurationRecord, AgendamientoConfigurationSchema, MongoAgendamientoRepository,
} from './infrastructure/mongo-configuration.repository';

@Module({
  imports: [
    SecurityModule, TimeModule, BusinessAccessModule, BusinessesModule, BusinessSetupModule,
    MongooseModule.forFeature([
      { name: AgendamientoConfigurationRecord.name, schema: AgendamientoConfigurationSchema },
      { name: AppointmentRecord.name, schema: AppointmentSchema },
    ]),
  ],
  controllers: [AgendamientoController, AgendamientoOperationController],
  providers: [
    { provide: AgendamientoRepository, useClass: MongoAgendamientoRepository },
    { provide: AppointmentRepository, useClass: MongoAppointmentRepository },
    AgendamientoWrites,
    AgendamientoConfigurationService,
    AgendamientoOperationService,
    AgendamientoOperatorAccessSource,
  ],
})
export class AgendamientoModule {}
