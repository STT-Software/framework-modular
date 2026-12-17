import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID,
  Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import {
  ACTIONS, CHANNELS, CRM_STAGES, ORDER_EVENTS, PIPELINE_STAGES,
  type ChannelConfigState, type ConversationAction, type ConversationChannel, type CrmStageId,
  type OrderNotificationEventType, type PipelineStageId,
} from '../../domain/conversation';

const WORK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const IfProvided = () => ValidateIf((_object, value) => value !== undefined);

class TextDto {
  @Matches(/\S/) @MaxLength(4096)
  text: string;
}

export class InboundDto extends TextDto {
  @IfProvided() @IsUUID('4')
  operationId?: string;

  @IsIn(CHANNELS)
  channel: ConversationChannel;

  @Matches(/^[+\d(). -]*\d[\d(). -]*$/) @MaxLength(32)
  phone: string;

  @IfProvided() @IsString() @MaxLength(160)
  name?: string;

  @IfProvided() @IsString() @MaxLength(160)
  lid?: string;

  @IfProvided() @IsString() @MaxLength(512)
  address?: string;
}

export class AgentMessageDto extends TextDto {
  @IfProvided() @IsBoolean()
  isInternalNote?: boolean;
}

export class OrderReceiptDto {
  @Matches(/\S/) @MaxLength(128)
  orderId: string;

  @IfProvided() @Matches(/\S/) @MaxLength(128)
  conversationId?: string;

  @IfProvided() @IsString() @MaxLength(4096)
  text?: string;
}

export class OrderEventDto {
  @Matches(/\S/) @MaxLength(128)
  orderId: string;

  @IsIn(ORDER_EVENTS)
  eventType: OrderNotificationEventType;
}

class PipelineOverrideDto {
  @IsIn(PIPELINE_STAGES)
  stage: PipelineStageId;

  @IsIn(PIPELINE_STAGES)
  autoSnapshot: PipelineStageId;
}

export class ConversationActionDto implements ConversationAction {
  @IsIn(ACTIONS)
  action: ConversationAction['action'];

  @IfProvided() @Matches(/\S/) @MaxLength(128)
  operatorId?: string;

  @IfProvided() @IsString() @MaxLength(4096)
  notes?: string;

  @IsOptional() @IsObject() @ValidateNested() @Type(() => PipelineOverrideDto)
  pipelineOverride?: PipelineOverrideDto | null;

  @IsOptional() @IsIn(CRM_STAGES)
  crmStageOverride?: CrmStageId | null;
}

class FaqDto {
  @Matches(/\S/) @MaxLength(128)
  id: string;

  @Matches(/\S/) @MaxLength(4096)
  question: string;

  @Matches(/\S/) @MaxLength(4096)
  answer: string;
}

class TemplateDto {
  @Matches(/\S/) @MaxLength(128)
  id: string;

  @IsIn(['menu', 'location', 'payment', 'tracking'])
  key: string;

  @IsString() @MaxLength(160)
  label: string;

  @IsString() @MaxLength(4096)
  text: string;
}

export class ChannelConfigDto implements Partial<ChannelConfigState> {
  @IfProvided() @IsString() @MaxLength(160)
  modelName?: ChannelConfigState['modelName'];

  @IfProvided() @IsNumber() @Min(0) @Max(2)
  temperature?: ChannelConfigState['temperature'];

  @IfProvided() @IsInt() @Min(100) @Max(8192)
  maxTokens?: ChannelConfigState['maxTokens'];

  @IfProvided() @IsString() @MaxLength(160)
  assistantName?: ChannelConfigState['assistantName'];

  @IfProvided() @IsIn(['friendly', 'professional', 'concise'])
  personality?: ChannelConfigState['personality'];

  @IfProvided() @IsIn(['tu', 'usted'])
  treatment?: ChannelConfigState['treatment'];

  @IfProvided() @IsIn(['guided', 'direct'])
  responseStyle?: ChannelConfigState['responseStyle'];

  @IfProvided() @IsArray() @ArrayMaxSize(100) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => FaqDto)
  faqs?: ChannelConfigState['faqs'];

  @IfProvided() @IsArray() @ArrayMaxSize(100) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => TemplateDto)
  templates?: ChannelConfigState['templates'];

  @IfProvided() @IsArray() @ArrayUnique() @IsIn(WORK_DAYS, { each: true })
  workDays?: ChannelConfigState['workDays'];

  @IfProvided() @IsBoolean()
  useEmojis?: ChannelConfigState['useEmojis'];

  @IfProvided() @IsBoolean()
  autoEscalateClaims?: ChannelConfigState['autoEscalateClaims'];

  @IfProvided() @IsBoolean()
  autoQuoteServices?: ChannelConfigState['autoQuoteServices'];

  @IfProvided() @IsBoolean()
  businessHoursEnabled?: ChannelConfigState['businessHoursEnabled'];

  @IfProvided() @IsBoolean()
  masterAutoReply?: ChannelConfigState['masterAutoReply'];

  @IfProvided() @IsBoolean()
  whatsappConnected?: ChannelConfigState['whatsappConnected'];

  @IfProvided() @IsString() @MaxLength(4096)
  instructions?: ChannelConfigState['instructions'];

  @IfProvided() @IsString() @MaxLength(4096)
  welcomeMessage?: ChannelConfigState['welcomeMessage'];

  @IfProvided() @IsString() @MaxLength(4096)
  handoffRules?: ChannelConfigState['handoffRules'];

  @IfProvided() @IsString() @MaxLength(4096)
  guardrails?: ChannelConfigState['guardrails'];

  @IfProvided() @IsString() @MaxLength(4096)
  servicesNote?: ChannelConfigState['servicesNote'];

  @IfProvided() @IsString() @MaxLength(4096)
  outOfHoursMessage?: ChannelConfigState['outOfHoursMessage'];

  @IfProvided() @IsString() @MaxLength(4096)
  whatsappNumber?: ChannelConfigState['whatsappNumber'];

  @IfProvided() @IsString() @MaxLength(4096)
  knowledgeNotes?: ChannelConfigState['knowledgeNotes'];

  @IfProvided() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  openTime?: ChannelConfigState['openTime'];

  @IfProvided() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  closeTime?: ChannelConfigState['closeTime'];
}
