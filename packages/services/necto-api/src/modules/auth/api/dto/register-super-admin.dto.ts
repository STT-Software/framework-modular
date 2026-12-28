import { AccountEmail, AccountPassword } from './account-fields';
import { Transform } from 'class-transformer';
import { Equals, IsIn, IsString, Matches, ValidateIf } from 'class-validator';
import { IDENTITY_DOCUMENT_TYPES, type IdentityDocumentType } from '../../domain/super-admin';

const toLowerTrimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

// Previous clients can still submit the document, but the two fields must travel together.
const hasDocument = (data: RegisterSuperAdminDto) =>
  data.identityDocumentType !== undefined || data.identityDocument !== undefined;

export class RegisterSuperAdminDto {
  /**
   * Cannot contain "@": that way, at login, an identifier with "@" is always an
   * email and one without it is always a username.
   */
  @Transform(toLowerTrimmed)
  @IsString()
  @Matches(/^[a-z0-9._-]{3,30}$/, {
    message: 'username must be 3 to 30 characters: letters, numbers, dot, hyphen or underscore',
  })
  username: string;

  @AccountEmail()
  email: string;

  @AccountPassword()
  password: string;

  @ValidateIf(hasDocument)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(IDENTITY_DOCUMENT_TYPES, {
    message: `identityDocumentType must be one of: ${IDENTITY_DOCUMENT_TYPES.join(', ')}`,
  })
  identityDocumentType?: IdentityDocumentType;

  /** Dots and spaces are removed (1.032.556.778 becomes 1032556778). */
  @ValidateIf(hasDocument)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[.\s]/g, '').toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9-]{5,20}$/, {
    message: 'identityDocument must be 5 to 20 characters: letters, numbers or hyphen',
  })
  identityDocument?: string;

  /** The terms and conditions must be accepted explicitly; the server records when. */
  @Equals(true, { message: 'acceptTerms must be true: the terms and conditions must be accepted' })
  acceptTerms: boolean;
}
