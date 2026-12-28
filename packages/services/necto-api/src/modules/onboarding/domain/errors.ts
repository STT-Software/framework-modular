import { DomainError } from '../../../platform/errors/domain-error';

/** Another account already uses the phone. The client tells it apart from other conflicts by its `code`. */
export class PhoneAlreadyInUseError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'phone-in-use';

  constructor() {
    super('Phone number already in use');
  }
}
