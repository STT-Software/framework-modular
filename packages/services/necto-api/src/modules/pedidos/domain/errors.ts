import { DomainError } from '../../../platform/errors/domain-error';

/** Business is unknown, paused, or not accessible to the caller (same 404 for all). */
export class PedidosBusinessNotFoundError extends DomainError {
  readonly kind = 'not-found';
  constructor() {
    super('Business not found');
  }
}

/** Pedidos module is not enabled for this business. */
export class PedidosNotEnabledError extends DomainError {
  readonly kind = 'forbidden';
  override readonly code = 'module-not-enabled';
  constructor() {
    super('This functionality is not enabled for the business');
  }
}

export class PedidosOperatorNotFoundError extends DomainError {
  readonly kind = 'not-found';
  constructor() {
    super('Operator not found');
  }
}

/** Request payload violated Pedidos domain validation rules. */
export class InvalidPedidosDataError extends DomainError {
  readonly kind = 'invalid';
  override readonly code = 'invalid-pedidos-data';
  override readonly fields: Record<string, string[]>;
  constructor(fields: Record<string, string[]>) {
    super('Invalid Pedidos configuration data');
    this.fields = fields;
  }
}

/** Another operator in this business already uses the given normalized email. */
export class DuplicatePedidosOperatorError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'duplicate-operator-email';
  override readonly fields: Record<string, string[]>;
  constructor(email: string) {
    super('An operator with this email already exists');
    this.fields = { email: [`Operator email "${email}" is already assigned in this business`] };
  }
}

/** Configuration failed full readiness validation and cannot be marked ready yet. */
export class PedidosIncompleteError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'pedidos-incomplete';
  override readonly fields: Record<string, string[]>;
  constructor(fields: Record<string, string[]>) {
    super('The Pedidos configuration is not complete');
    this.fields = fields;
  }
}

/** Optimistic lock retries were exhausted due to concurrent updates. */
export class ConcurrentPedidosChangeError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'concurrent-change';
  constructor() {
    super('The configuration was changed at the same time; reload it and try again');
  }
}

/** Operational order does not exist in this business. */
export class PedidosOrderNotFoundError extends DomainError {
  readonly kind = 'not-found';
  override readonly code = 'pedidos-order-not-found';
  constructor() {
    super('Order not found');
  }
}

/** Order version did not match the latest stored version (optimistic concurrency conflict). */
export class StalePedidosOrderError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'stale-order';
  constructor() {
    super('The order was modified by another request; reload it and try again');
  }
}

/** Requested state transition or mutation is not valid for the current order state or modality. */
export class InvalidOrderTransitionError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'invalid-order-transition';
  constructor(message = 'This transition is not allowed for the order') {
    super(message);
  }
}

/** Caller lacks the operational role or stage permission required for this action. */
export class PedidosOperationForbiddenError extends DomainError {
  readonly kind = 'forbidden';
  override readonly code = 'pedidos-operation-forbidden';
  constructor(message = 'You do not have permission to perform this operation') {
    super(message);
  }
}

/** The same Idempotency-Key was reused with a different request payload. */
export class PedidosIdempotencyConflictError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'idempotency-key-reused';
  constructor(message = 'This idempotency key was already used with a different request payload') {
    super(message);
  }
}

/** Business is currently closed and configured to reject unscheduled orders outside operating hours. */
export class PedidosOutOfHoursError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'out-of-hours';
  override readonly fields?: Record<string, string[]>;
  constructor(autoReplyMessage?: string) {
    const trimmed = autoReplyMessage?.trim();
    super(
      trimmed
        ? `Business is currently closed for unscheduled orders: ${trimmed}`
        : 'Business is currently closed and not accepting unscheduled orders',
    );
    this.fields = trimmed ? { outOfHoursMessage: [trimmed] } : undefined;
  }
}

export class ConversationNotFoundError extends DomainError {
  readonly kind = 'not-found';
  override readonly code = 'conversation-not-found';
  constructor() {
    super('Conversation not found');
  }
}

export class PickupNotFoundError extends DomainError {
  readonly kind = 'not-found';
  override readonly code = 'pickup-not-found';
  constructor() {
    super('Pickup not found');
  }
}

export class InvalidPickupTransitionError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'invalid-pickup-transition';
  constructor() {
    super('Pickup status cannot be changed as requested. Reload the pickup and try again.');
  }
}

export class PickupScheduleNotFoundError extends DomainError {
  readonly kind = 'not-found';
  override readonly code = 'pickup-schedule-not-found';
  constructor() {
    super('Pickup schedule not found');
  }
}

export class CatalogFileNotFoundError extends DomainError {
  readonly kind = 'not-found';
  override readonly code = 'catalog-file-not-found';
  constructor() {
    super('Catalog file not found');
  }
}

export class CatalogFileInUseError extends DomainError {
  readonly kind = 'conflict';
  override readonly code = 'catalog-file-in-use';
  constructor() {
    super('Remove references to this file before deleting it');
  }
}
