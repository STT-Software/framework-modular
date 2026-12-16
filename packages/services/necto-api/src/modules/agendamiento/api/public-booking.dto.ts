import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsNotEmpty, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';
import type { AppointmentDraft } from '../domain/appointment';
import { MODALITIES } from '../domain/configuration';

export class PublicSlotsDto {
  @IsUUID('4')
  professionalId: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date: string;
}

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class PublicAppointmentDto extends PublicSlotsDto {
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  time: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  clientName: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/[ ()-]/g, '') : value)
  @Matches(/^\+?\d{7,15}$/)
  clientPhone: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  service: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(MODALITIES)
  modality?: AppointmentDraft['modality'];

  @ValidateIf((_, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}
