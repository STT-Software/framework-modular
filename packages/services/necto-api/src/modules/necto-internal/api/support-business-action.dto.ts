import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsMongoId, IsString, IsUUID, Length, MaxLength, Min, ValidateIf } from 'class-validator';
import { normalizeEmail } from '../../../platform/text/normalize';
import {
  SUPPORT_BUSINESS_ACTION_KINDS, type SupportBusinessActionKind, type SupportBusinessActionRequest,
} from '../domain/support-business-action';
import { SupportCaseParams } from './support-case.dto';

function trim({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function lower({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.toLowerCase() : value;
}

export class SupportBusinessActionDto {
  @Transform(lower)
  @IsUUID('4')
  operationId: string;

  @Transform(lower)
  @IsMongoId()
  businessId: string;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsIn(SUPPORT_BUSINESS_ACTION_KINDS)
  kind: SupportBusinessActionKind;

  @Transform(trim)
  @IsString()
  @Length(1, 400)
  reason: string;

  @ValidateIf((dto: SupportBusinessActionDto) => dto.kind === 'business-administrator')
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  name: string;

  @ValidateIf((dto: SupportBusinessActionDto) => dto.kind === 'contact-email' || dto.kind === 'business-administrator')
  @Transform(({ value }) => typeof value === 'string' ? normalizeEmail(value) : value)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ValidateIf((dto: SupportBusinessActionDto) => dto.kind === 'transfer-ownership')
  @Transform(lower)
  @IsMongoId()
  newOwnerId: string;

  @ValidateIf((dto: SupportBusinessActionDto) => dto.kind === 'transfer-ownership')
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  confirmName: string;
}

export class SupportBusinessActionParams extends SupportCaseParams {
  @Transform(lower)
  @IsUUID('4')
  operationId: string;
}

export function toActionRequest(dto: SupportBusinessActionDto): SupportBusinessActionRequest {
  const { operationId, businessId, expectedVersion, kind, reason } = dto;
  const common = { operationId, businessId, expectedVersion, reason };
  switch (kind) {
    case 'contact-email': return { ...common, kind, email: dto.email };
    case 'business-administrator': return { ...common, kind, name: dto.name, email: dto.email };
    case 'transfer-ownership': return { ...common, kind, newOwnerId: dto.newOwnerId, confirmName: dto.confirmName };
  }
}
