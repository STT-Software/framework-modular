import { DomainError } from '../../../platform/errors/domain-error';

/** The support module owns staff authorization, verification and the case audit. */
export abstract class SuperAdminEmailSupport {
  abstract checkDestination(id: string, newEmail: string): Promise<string>;
  abstract update(id: string, expectedCurrentEmail: string, newEmail: string): Promise<void>;
}

export class AccountEmailError extends DomainError {
  constructor(readonly kind: 'invalid' | 'not-found' | 'conflict', readonly code: string, message: string) {
    super(message);
  }
}
