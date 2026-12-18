import { IsDateString, IsIn, IsInt, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PIPELINE_STAGES, type PipelineStageId } from '../../domain/conversation';
import { OPPORTUNITY_ACTIONS, type OpportunityCommand } from '../../domain/opportunity-types';

const provided = () => ValidateIf((_object, value) => value !== undefined);

export class OpportunityDto implements OpportunityCommand {
  @IsUUID('4') operationId: string;
  @IsInt() @Min(1) expectedVersion: number;
  @IsIn(OPPORTUNITY_ACTIONS) action: OpportunityCommand['action'];
  @ValidateIf((_object, value) => value != null) @IsInt() @Min(0) @Max(999999999999)
  estimate?: number | null;
  @provided() @IsInt() @Min(1) assistanceVersion?: number;
  @provided() @IsUUID('4') opportunityId?: string;
  @provided() @IsIn(PIPELINE_STAGES) stage?: PipelineStageId;
  @provided() @Matches(/\S/) @MaxLength(120) ownerId?: string;
  @provided() @Matches(/\S/) @MaxLength(200) task?: string;
  @provided() @IsDateString({ strict: true }) @Matches(/Z$/) dueAt?: string;
  @provided() @Matches(/\S/) @MaxLength(120) orderId?: string;
  @provided() @Matches(/\S/) @MaxLength(400) reason?: string;
}
