import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export function AccountEmail() {
  return applyDecorators(
    Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    IsEmail({}, { message: 'email must be a valid email address' }),
    MaxLength(254),
  );
}

export function AccountPassword() {
  return applyDecorators(
    IsString(),
    MinLength(8, { message: 'password must be at least 8 characters long' }),
    MaxLength(72, { message: 'password must be at most 72 characters long' }),
  );
}
