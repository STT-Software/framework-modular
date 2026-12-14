import { DomainError } from '../../../platform/errors/domain-error';

export class BusinessNotFoundError extends DomainError {
  readonly kind = 'not-found';

  constructor() {
    super('Business not found');
  }
}

/** The same Idempotency-Key was used for a different request. */
export class IdempotencyKeyReusedError extends DomainError {
  readonly kind = 'conflict';

  constructor() {
    super('That Idempotency-Key was already used with a different request');
  }
}

/** The original creation key remains consumed after the business leaves the creator's account. */
export class BusinessCreationTransferredError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'business-creation-transferred';

  constructor() {
    super('This creation key belongs to a business that is now under another owner');
  }
}

/** Someone changed the business between reading it and saving the edit. */
export class ConcurrentModificationError extends DomainError {
  readonly kind = 'conflict';

  constructor() {
    super('The business was changed by someone else; reload it and try again');
  }
}

/** Deleting a business is destructive, so the owner has to type its exact name first. */
export class BusinessDeleteConfirmationError extends DomainError {
  readonly kind = 'invalid';

  constructor() {
    super('Business name confirmation does not match');
  }
}

export class SupportBusinessNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'support-business-not-found';

  constructor() { super('The business does not belong to the expected account'); }
}

export class SupportBusinessChangedError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-business-changed';

  constructor() { super('The business has changed; reload before trying again'); }
}

export class SupportBusinessOperationReusedError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'support-business-operation-reused';

  constructor() { super('This business support operation was already applied with different parameters'); }
}
