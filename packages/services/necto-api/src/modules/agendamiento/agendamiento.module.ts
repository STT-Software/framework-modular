import { UpcomingAppointments } from './application/upcoming-appointments';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessSetupModule } from '../business-setup/public';
import { BusinessesModule } from '../businesses/public';
import { PublicBookingController } from './api/public-booking.controller';
import { PublicBookingService } from './application/public-booking.service';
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
  controllers: [PublicBookingController, AgendamientoController, AgendamientoOperationController],
  providers: [
    { provide: AgendamientoRepository, useClass: MongoAgendamientoRepository },
    { provide: AppointmentRepository, useClass: MongoAppointmentRepository },
    AgendamientoWrites,
    PublicBookingService,
    AgendamientoConfigurationService,
    AgendamientoOperationService,
    AgendamientoOperatorAccessSource,
    { provide: UpcomingAppointments, useExisting: AgendamientoOperationService },
  ],
  exports: [UpcomingAppointments],
})
export class AgendamientoModule {}
