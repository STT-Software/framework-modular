import { IsBoolean, IsIn, IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';
import { WHATSAPP_ACTIONS, WHATSAPP_EVENTS, type WhatsAppDemoInput, type WhatsAppEventId } from '../../domain/whatsapp-demo';

/** The domain also checks which fields apply to each action and which events this business has. */
export class WhatsAppDemoDto implements WhatsAppDemoInput {
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER - 1)
  version: number;

  @IsIn(WHATSAPP_ACTIONS)
  action: WhatsAppDemoInput['action'];

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(WHATSAPP_EVENTS.map(event => event.id))
  eventId?: WhatsAppEventId;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  enabled?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  text?: string;
}
