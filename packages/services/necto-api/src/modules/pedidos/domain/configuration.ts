import {
  DEFAULT_CARRIERS,
  PROFILE_DEFAULTS,
  type CancellationStage,
  type CarrierId,
  type ConfirmationExpiryAction,
  type ConfirmationMode,
  type OnSiteMode,
  type OperatorStage,
  type OutOfHoursPolicy,
  type PaymentMethodId,
  type PedidosModality,
  type PedidosProfileId,
  type PedidosStep,
  type PickupScheduleMode,
  type ShippingPricingMode,
} from './catalog';

export interface CarrierConfig {
  id: CarrierId;
  name: string;
  enabled: boolean;
  isDefault: boolean;
}

export interface FulfillmentSettings {
  hasOwnCourier: boolean;
  carriers: CarrierConfig[];
  pickupMode: PickupScheduleMode;
  confirmationMode: ConfirmationMode;
  whatsappNumber: string;
  riskThresholdActive: boolean;
  maxShippingCostRisk: number;
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
  minimumOrderActive: boolean;
  minimumOrderAmount: number;
}

export interface PaymentPoliciesSettings {
  methods: PaymentMethodId[];
  requireTransferReceipt: boolean;
  requirePrepaymentBeforePrep: boolean;
  confirmationExpiryAction: ConfirmationExpiryAction;
  cancellationLimit: CancellationStage;
}

export interface SlaSettings {
  confirmationMinutes: number;
  preparationMinutes: number;
  dispatchMinutes: number;
  urgencyThresholdMinutes: number;
  outOfHoursPolicy: OutOfHoursPolicy;
  outOfHoursAutoReply: boolean;
  outOfHoursMessage: string;
}

export interface PedidosCashGrant {
  grantedBy: string;
  grantedAt: Date;
}

/**
 * A person assigned to operate Pedidos in this business. Only the assignment lives here: the person signs in through
 * `business-access` with the same normalized email, and removing them never deletes their identity or other accesses.
 */
export interface PedidosOperator {
  id: string;
  name: string;
  /** Normalized: trimmed and lowercase. Unique among the operators of the business. */
  email: string;
  phone: string | null;
  /** At least one operational stage. */
  stages: OperatorStage[];
  /** Whether this operator is explicitly authorized to collect cash and record payments. */
  canCollectCash: boolean;
  /** Audit metadata for the active cash permission grant, or null when not granted. */
  cashGrant: PedidosCashGrant | null;
  /** Timestamp when cash collection permission was last revoked, or null if never revoked / currently active. */
  cashRevokedAt: Date | null;
  createdAt: Date;
}

/** Immutable snapshot of the last valid published commercial policy used by live operations. */
export interface PedidosPublishedSnapshot {
  version: number;
  profile: PedidosProfileId;
  modalities: PedidosModality[];
  onSiteMode: OnSiteMode;
  fulfillment: FulfillmentSettings;
  payments: PaymentPoliciesSettings;
  sla: SlaSettings;
  publishedAt: Date;
}

/** Whole Pedidos configuration of ONE business, stored as a single atomically versioned document. */
export interface PedidosConfiguration {
  businessId: string;
  profile: PedidosProfileId;
  /** Whether the initial category-suggested defaults have been applied. Applied once on first open. */
  seeded: boolean;
  /** True after a policy edit; cleared when resetting to a profile preset. */
  touched: boolean;
  modalities: PedidosModality[];
  onSiteMode: OnSiteMode;
  fulfillment: FulfillmentSettings;
  payments: PaymentPoliciesSettings;
  sla: SlaSettings;
  operators: PedidosOperator[];
  currentStep: PedidosStep | null;
  visitedSteps: PedidosStep[];
  /** When the configuration was marked ready. Cleared while policy changes are pending. */
  readyAt: Date | null;
  /** Last valid published commercial policy snapshot; preserved across draft edits until re-completed. */
  publishedSnapshot: PedidosPublishedSnapshot | null;
  /** Optimistic concurrency version incremented on every write. */
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export function policyContent({ profile, modalities, onSiteMode, fulfillment, payments, sla }: PedidosConfiguration | PedidosPublishedSnapshot) {
  return { profile, modalities, onSiteMode, fulfillment, payments, sla };
}

export function cloneDefaultCarriers(): CarrierConfig[] {
  return DEFAULT_CARRIERS.map((carrier) => ({ ...carrier }));
}

export function defaultsForProfile(profile: PedidosProfileId): {
  modalities: PedidosModality[];
  onSiteMode: OnSiteMode;
  fulfillment: FulfillmentSettings;
  payments: PaymentPoliciesSettings;
  sla: SlaSettings;
} {
  const preset = PROFILE_DEFAULTS[profile];
  return {
    modalities: [...preset.modalities],
    onSiteMode: preset.onSiteMode,
    fulfillment: {
      ...preset.fulfillment,
      carriers: cloneDefaultCarriers(),
    },
    payments: {
      ...preset.payments,
      methods: [...preset.payments.methods],
    },
    sla: { ...preset.sla },
  };
}

/** Creates an unseeded configuration shell for a business; `ensureSeeded` populates the category-suggested preset once. */
export function newPedidosConfiguration(businessId: string, now: Date, profile: PedidosProfileId = 'general'): PedidosConfiguration {
  const defaults = defaultsForProfile(profile);
  return {
    businessId,
    profile,
    seeded: false,
    touched: false,
    modalities: defaults.modalities,
    onSiteMode: defaults.onSiteMode,
    fulfillment: defaults.fulfillment,
    payments: defaults.payments,
    sla: defaults.sla,
    operators: [],
    currentStep: null,
    visitedSteps: [],
    readyAt: null,
    publishedSnapshot: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}
