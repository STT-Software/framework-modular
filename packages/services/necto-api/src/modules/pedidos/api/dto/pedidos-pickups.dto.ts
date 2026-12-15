import { ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsISO8601, IsPositive, IsString, Matches } from 'class-validator';
import {
  PICKUP_SLOTS, WEEKDAYS, type PickupInput, type PickupSlot, type RecurringPickupInput, type Weekday,
} from '../../domain/pickup';

class PickupDetailsDto {
  @Matches(/\S/)
  carrier: string;

  @Matches(/\S/)
  warehouse: string;

  @IsPositive()
  packages: number;
}

export class CreatePickupDto extends PickupDetailsDto implements PickupInput {
  @IsIn(['occasional'])
  kind: 'occasional';

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  date: string;

  @Matches(/\S/)
  timeSlot: string;

  @Matches(/\S/)
  dispatcher: string;
}

export class SavePickupScheduleDto extends PickupDetailsDto implements RecurringPickupInput {
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(WEEKDAYS, { each: true })
  days: Weekday[];

  @Matches(/\S/)
  address: string;

  @Matches(/\S/)
  dispatcherFirstName: string;

  @Matches(/\S/)
  dispatcherLastName: string;

  @IsIn(PICKUP_SLOTS)
  slot: PickupSlot;

  @IsString()
  notes: string;
}

export class SetPickupActiveDto {
  @IsBoolean()
  enabled: boolean;
}
