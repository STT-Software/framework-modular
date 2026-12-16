import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsDefined, IsEmail, IsIn, IsInt,
  IsNotEmpty, IsObject, IsString, IsUUID, Matches, MaxLength, Min, ValidateNested,
} from 'class-validator';
import {
  DAYS, DURATIONS, MODALITIES, PERMISSIONS, PROFILES, REMINDER_HOURS, STEPS,
  type Day, type Operator, type Professional, type Profile, type Rules, type Settings, type SetupStep, type Workday,
} from '../domain/configuration';

const text = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const email = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

class RangeDto {
  @Matches(time)
  start: string;
  @Matches(time)
  end: string;
}
class WorkdayDto implements Workday {
  @IsIn(DAYS)
  day: Day;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => RangeDto)
  ranges: RangeDto[];
}
export class ProfessionalScheduleDto implements Pick<Professional, 'slotMinutes' | 'availability'> {
  @IsIn(DURATIONS)
  slotMinutes: Professional['slotMinutes'];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => WorkdayDto)
  availability: WorkdayDto[];
}
class ProfessionalDto extends ProfessionalScheduleDto implements Professional {
  @IsUUID('4')
  id: string;
  @Transform(text)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
  @Transform(text)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  specialty: string;
}
class OperatorDto implements Operator {
  @IsUUID('4')
  id: string;
  @Transform(text)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
  @Transform(email)
  @IsEmail()
  @MaxLength(254)
  email: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  professionalIds: string[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PERMISSIONS.length)
  @ArrayUnique()
  @IsIn(PERMISSIONS, { each: true })
  permissions: Operator['permissions'];
  @IsBoolean()
  active: boolean;
}
class RulesDto implements Rules {
  @IsIn(DURATIONS)
  durationMinutes: Rules['durationMinutes'];
  @IsIn([...MODALITIES, 'both'])
  modality: Rules['modality'];
  @IsIn(REMINDER_HOURS)
  reminderHours: Rules['reminderHours'];
  @IsBoolean()
  allowCancelByWhatsApp: boolean;
  @IsBoolean()
  allowRescheduleByWhatsApp: boolean;
}
export class ConfigurationDto implements Settings {
  @IsInt()
  @Min(0)
  revision: number;
  @IsIn(STEPS)
  currentStep: SetupStep;
  @IsIn(PROFILES)
  profile: Profile;
  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ProfessionalDto)
  professionals: ProfessionalDto[];
  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => OperatorDto)
  operators: OperatorDto[];
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => RulesDto)
  rules: RulesDto;
}
