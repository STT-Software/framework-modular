import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsString, IsUUID, Matches, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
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

class AutomationRuleDto {
  @IsIn(PIPELINE_STAGES) stage: PipelineStageId;
  @IsIn(['suggest', 'high', 'medium']) threshold: 'suggest' | 'high' | 'medium';
  @IsString() @MaxLength(300) phrase: string;
}

export class AssistanceSettingsDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray() @ArrayMinSize(5) @ArrayMaxSize(5)
  @Type(() => AutomationRuleDto) @ValidateNested({ each: true }) rules?: AutomationRuleDto[];
  @IsInt() @Min(0) expectedVersion: number;
  @IsBoolean() enabled: boolean;
}

export class AppointmentLinkDto {
  @IsUUID('4') opportunityId: string;
  @IsUUID('4') appointmentId: string;
  @IsBoolean() linked: boolean;
}
