import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';
import { AccountEmail, AccountPassword } from './account-fields';

export class RequestPasswordResetDto {
  @AccountEmail()
  email: string;
}

export class ConfirmPasswordResetDto extends RequestPasswordResetDto {
  @Transform(({ value }) => typeof value === 'string' ? value.replace(/\s/g, '') : value)
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code: string;

  @AccountPassword()
  newPassword: string;
}
