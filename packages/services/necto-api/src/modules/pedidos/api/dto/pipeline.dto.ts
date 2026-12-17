import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsUUID, IsIn, IsInt, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { PIPELINE_STAGES, type PipelineStageId } from '../../domain/opportunity-types';

class PipelineStageDto {
  @IsIn(PIPELINE_STAGES) id: PipelineStageId;
  @Matches(/\S/) @MaxLength(36) label: string;
  @Matches(/^#[\da-f]{6}$/i) color: string;
}

export class PipelineDto {
  @IsInt() @Min(0) expectedVersion: number;
  @IsArray() @ArrayMinSize(5) @ArrayMaxSize(5)
  @ValidateNested({ each: true }) @Type(() => PipelineStageDto)
  stages: PipelineStageDto[];
}

export class AppointmentLinkDto {
  @IsUUID('4') opportunityId: string;
  @IsUUID('4') appointmentId: string;
  @IsBoolean() linked: boolean;
}
