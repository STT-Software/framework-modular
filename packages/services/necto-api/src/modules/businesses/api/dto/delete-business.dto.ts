import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trimmed } from './field-transforms';

/**
 * Deleting a business is destructive, so the owner has to type its exact name. The name is only a
 * confirmation: the service compares it with the stored one and the request never selects which business.
 */
export class DeleteBusinessDto {
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty({ message: 'confirmName must be the exact name of the business' })
  @MaxLength(120)
  confirmName: string;
}
