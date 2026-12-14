import { Transform } from 'class-transformer';
import { IsIn, IsMongoId, IsString, Length } from 'class-validator';
import { SUPPORT_CASE_TYPES, type OpenSupportCase, type SupportCaseType } from '../domain/support-case';

export class SupportNoteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 400)
  note: string;
}

export class OpenSupportCaseDto extends SupportNoteDto implements OpenSupportCase {
  @IsMongoId()
  clientId: string;

  @IsIn(SUPPORT_CASE_TYPES)
  type: SupportCaseType;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 80)
  subject: string;
}

export class SupportCaseParams {
  @IsMongoId()
  id: string;
}
