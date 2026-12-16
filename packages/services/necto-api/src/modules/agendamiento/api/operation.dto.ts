import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';
import { STATUSES, type AppointmentDraft, type AppointmentStatus, type BookingTime } from '../domain/appointment';
import { DURATIONS, MODALITIES, type Rules } from '../domain/configuration';
import { ProfessionalScheduleDto } from './configuration.dto';

const date = /^\d{4}-\d{2}-\d{2}$/;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const trimmed = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class DateFilterDto {
  @Matches(date)
  from: string;
  @Matches(date)
  to: string;
  @IsOptional()
  @IsUUID('4')
  professionalId?: string;
}

export class AgendaQueryDto extends DateFilterDto {
  @IsIn(['agenda', 'calendar'])
  view: 'agenda' | 'calendar';
}

export class AvailabilityQueryDto {
  @IsOptional()
  @IsUUID('4')
  appointmentId?: string;
  @Matches(date)
  date: string;
  @IsUUID('4')
  professionalId: string;
  @Type(() => Number)
  @IsIn(DURATIONS)
  durationMinutes: Rules['durationMinutes'];
}

class BookingTimeDto implements BookingTime {
  @Matches(date)
  date: string;
  @Matches(time)
  time: string;
  @IsIn(DURATIONS)
  durationMinutes: Rules['durationMinutes'];
}

export class AppointmentDto extends BookingTimeDto implements AppointmentDraft {
  @IsUUID('4')
  requestId: string;
  @IsUUID('4')
  professionalId: string;
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  clientName: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/[ ()-]/g, '') : value)
  @Matches(/^\+?\d{7,15}$/)
  clientPhone: string;
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  service: string;
  @IsIn(MODALITIES)
  modality: AppointmentDraft['modality'];
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class StatusDto {
  @IsInt()
  @Min(1)
  revision: number;
  @IsIn(STATUSES)
  status: AppointmentStatus;
}

export class RescheduleDto extends BookingTimeDto {
  @IsInt()
  @Min(1)
  revision: number;
}

export class AvailabilityDto extends ProfessionalScheduleDto {
  @IsInt()
  @Min(1)
  revision: number;
}
