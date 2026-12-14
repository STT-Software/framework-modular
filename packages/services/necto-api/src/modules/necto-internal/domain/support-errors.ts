import { DomainError } from '../../../platform/errors/domain-error';

export class SupportClientNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-client-not-found';

  constructor() { super('The client account was not found'); }
}

export class SupportCaseNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-case-not-found';

  constructor() { super('The support case was not found'); }
}

export class SupportCaseResolvedError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-case-resolved';

  constructor() { super('The support case has already been resolved'); }
}

export class SupportBusinessNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-business-not-found';

  constructor() { super('The business was not found for this client'); }
}

export class SupportOwnerNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-owner-not-found';

  constructor() { super('The destination SuperAdmin was not found'); }
}

export class SupportBusinessConfirmationError extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'support-business-confirmation-mismatch';

  constructor() { super('The business name confirmation does not match'); }
}

export class SupportSameOwnerError extends DomainError {
  readonly kind = 'invalid';
  readonly code = 'support-same-owner';

  constructor() { super('The destination SuperAdmin already owns the business'); }
}

export class SupportBusinessChangedError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-business-changed';

  constructor() { super('The business has changed; reload it and try again'); }
}

export class SupportActionPendingError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-action-pending';

  constructor() { super('The support case has a business action in progress'); }
}

export class SupportActionConflictError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-action-conflict';

  constructor() { super('The operation ID was already used with a different request'); }
}

export class SupportActionNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-action-not-found';

  constructor() { super('The business action was not found for this case'); }
}
