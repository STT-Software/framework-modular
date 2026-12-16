import { Transform } from 'class-transformer';
import { IsEmail, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { normalizeEmail } from '../../../platform/text/normalize';

class EmailOperationDto {
  @Transform(({ value }) => typeof value === 'string' ? value.toLowerCase() : value)
  @IsUUID('4')
  operationId: string;
}

export class RequestAccountEmailDto extends EmailOperationDto {
  @Transform(({ value }) => typeof value === 'string' ? normalizeEmail(value) : value)
  @IsEmail()
  @MaxLength(254)
  newEmail: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 400)
  reason: string;
}

export class ConfirmAccountEmailDto extends EmailOperationDto {
  @Transform(({ value }) => typeof value === 'string' ? value.replace(/\s/g, '') : value)
  @IsString()
  @Matches(/^\d{6}$/)
  code: string;
}
