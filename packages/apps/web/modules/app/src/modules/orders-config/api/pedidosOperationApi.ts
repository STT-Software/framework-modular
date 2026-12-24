import type { AssistanceSettings } from "../operation/domain/assistance";
import type { PipelineAppointment, PipelineLayout, StageStyle } from "../operation/domain/pipeline";
import type { OpportunityCommand, Owner } from "../operation/domain/opportunity";
import type {
  ChannelConfigState, Conversation, ConversationChannel, CrmStageId, OrderNotificationEventType, PipelineOverrideEntry,
} from "../operation/domain/conversationsDomain";
import type { CatalogFileEntry, CatalogProduct } from "../operation/domain/catalogDomain";
import type { Pickup, PickupInput, PickupStatus, RecurringPickup, RecurringPickupInput } from "../operation/domain/pickupDomain";
import { DELIVERY_FAILURE_MOTIVES, type Incident, type ResolutionInput } from "../operation/domain/incidentDomain";
import { AccessError, type AccessErrorKind } from "@/modules/business-access/public";
import type {
  CancellationStage,
  CarrierConfig,
  ConfirmationExpiryAction,
  ConfirmationMode,
  OnSiteMode,
  OrderOperatorStage,
  OrdersProfileId,
  OutOfHoursPolicy,
  PaymentMethodId,
  PickupScheduleMode,
  ShippingPricingMode,
} from "../types";
import type {
  CancellationCause,
  DefaultOrderStage,
  Order,
  OrderAddress,
  OrderCancellation,
  OrderColumn,
  OrderChannel,
  OrderDeliveryAttempt,
  OrderDeliveryFailureMotive,
  OrderDeliveryFailureOutcome,
  OrderExtraCharge,
  OrderItem,
  OrderModality,
  OrderOperatorAudit,
  OrderPaymentClosing,
  OrderPaymentMethod,
  OrderStatusEvent,
  PaymentJournalEntry,
  ReturnStatus,
  SavedCustomerAddress,
} from "../operation/domain/order";

/**
 * HTTP client for the operational `/pedidos/businesses/:businessId/operation/:role/*` routes of `necto-api`.
 * Mirrors `pedidosApi.ts` base URL logic (`VITE_PEDIDOS_API_URL` or `/api/pedidos`) and error shape.
 */
const BASE_URL =
  (import.meta.env.VITE_PEDIDOS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/pedidos";
const TIMEOUT_MS = 20_000;

export type PedidosOperationRole = "admin" | "operator";
export type BackendOrderModality = "delivery" | "pickup" | "on_site";

export class PedidosOperationApiError extends AccessError {
  constructor(
    kind: AccessErrorKind,
    status: number | null,
    message: string,
    readonly fields: Record<string, string[]> = {},
    readonly code: string | null = null,
  ) {
    super(kind, status, message);
    this.name = "PedidosOperationApiError";
  }
}

interface ErrorBody {
  message?: string | string[];
  code?: string;
  fields?: Record<string, string[]>;
}

function kindOf(status: number, code: string | undefined): AccessErrorKind {
  if (status === 400 || status === 409) return "validation";
  if (status === 401) return "session-expired";
  if (status === 403) return code === "reverification-required" ? "reverification-required" : "forbidden";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  return "server";
}

export function toBackendModality(modality: OrderModality): BackendOrderModality {
  return modality === "onsite" ? "on_site" : modality;
}

export function fromBackendModality(modality: BackendOrderModality): OrderModality {
  return modality === "on_site" ? "onsite" : modality;
}

// ---------------------------------------------------------------------------
// Wire response shapes from `pedidos-operation.response.ts`
// ---------------------------------------------------------------------------

interface ApiOrderResponse {
  id: string;
  businessId: string;
  code: string;
  version: number;
  configVersion: number;
  currency: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  extraCharges: OrderExtraCharge[];
  shippingFee: number;
  subtotal: number;
  total: number;
  modality: BackendOrderModality;
  table?: string;
  address?: OrderAddress;
  carrier?: string;
  courierName?: string;
  trackingNumber?: string;
  paymentMethod: OrderPaymentMethod;
  paid: boolean;
  paidWith?: number;
  paymentClosing?: OrderPaymentClosing;
  channel: OrderChannel;
  conversationId?: string;
  receiptId?: string;
  stage: DefaultOrderStage;
  scheduledFor: string | null;
  workflow?: Order["workflow"];
  urgent: boolean;
  notes?: string;
  cancellation?: OrderCancellation;
  deliveryAttempts: OrderDeliveryAttempt[];
  statusHistory: OrderStatusEvent[];
  operatorTrail: OrderOperatorAudit[];
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface ApiCustomerAddressResponse {
  id: string;
  businessId: string;
  phone: string;
  customerName: string;
  address: OrderAddress;
  createdAt: string;
  updatedAt: string;
}

interface ApiOperationPolicyResponse {
  version: number;
  profile: OrdersProfileId;
  modalities: BackendOrderModality[];
  onSiteMode: OnSiteMode;
  hasOwnCourier: boolean;
  carriers: CarrierConfig[];
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
  minimumOrderActive: boolean;
  minimumOrderAmount: number;
  paymentMethods: PaymentMethodId[];
  allowedOrderPaymentMethods: OrderPaymentMethod[];
  requirePrepaymentBeforePrep: boolean;
  cancellationLimit: CancellationStage;
  outOfHoursPolicy: OutOfHoursPolicy;
  outOfHoursAutoReply: boolean;
  outOfHoursMessage: string;
  openNow: boolean;
  usingPublishedSnapshot: boolean;
}

export interface OrderBoardLayout {
  version: number;
  columns: OrderColumn[];
}

interface ApiWorkspaceResponse {
  boardLayout: OrderBoardLayout | null;
  business: {
    id: string;
    name: string;
    currency: string;
    timezone: string;
  };
  actor: {
    id?: string;
    name: string;
    email: string;
    role: PedidosOperationRole;
    stages: OrderOperatorStage[];
    canCollectCash?: boolean;
  };
  configVersion: number;
  configReady: boolean;
  modalities: BackendOrderModality[];
  onSiteMode: OnSiteMode;
  fulfillment: {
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
  };
  payments: {
    methods: PaymentMethodId[];
    requireTransferReceipt: boolean;
    requirePrepaymentBeforePrep: boolean;
    confirmationExpiryAction: ConfirmationExpiryAction;
    cancellationLimit: CancellationStage;
  };
  sla: {
    confirmationMinutes: number;
    preparationMinutes: number;
    dispatchMinutes: number;
    urgencyThresholdMinutes: number;
    outOfHoursPolicy: OutOfHoursPolicy;
    outOfHoursAutoReply: boolean;
    outOfHoursMessage: string;
  };
  policy?: ApiOperationPolicyResponse | null;
  orders: ApiOrderResponse[];
  addresses: ApiCustomerAddressResponse[];
  journal: PaymentJournalEntry[];
}

// ---------------------------------------------------------------------------
// Public request & mapped response interfaces
// ---------------------------------------------------------------------------

export interface PedidosOperationPolicy {
  confirmation?: {
    mode: ConfirmationMode;
    riskThresholdActive: boolean;
    maxShippingCostRisk: number;
    requireTransferReceipt: boolean;
  };
  version: number;
  profile: OrdersProfileId;
  modalities: OrderModality[];
  onSiteMode: OnSiteMode;
  hasOwnCourier: boolean;
  carriers: CarrierConfig[];
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
  minimumOrderActive: boolean;
  minimumOrderAmount: number;
  paymentMethods: PaymentMethodId[];
  allowedOrderPaymentMethods: OrderPaymentMethod[];
  requirePrepaymentBeforePrep: boolean;
  cancellationLimit: CancellationStage;
  outOfHoursPolicy: OutOfHoursPolicy;
  outOfHoursAutoReply: boolean;
  outOfHoursMessage: string;
  openNow: boolean;
  usingPublishedSnapshot: boolean;
}

export interface PedidosOperationWorkspace {
  boardLayout: OrderBoardLayout | null;
  business: ApiWorkspaceResponse["business"];
  actor: {
    id?: string;
    name: string;
    email: string;
    role: PedidosOperationRole;
    stages: OrderOperatorStage[];
    canCollectCash: boolean;
  };
  configVersion: number;
  configReady: boolean;
  modalities: OrderModality[];
  onSiteMode: OnSiteMode;
  fulfillment: ApiWorkspaceResponse["fulfillment"];
  payments: ApiWorkspaceResponse["payments"];
  sla: ApiWorkspaceResponse["sla"];
  policy: PedidosOperationPolicy | null;
  orders: Order[];
  addresses: SavedCustomerAddress[];
  journal: PaymentJournalEntry[];
}

export interface CreateOperationOrderPayload {
  customerName: string;
  customerPhone: string;
  items: Array<Omit<OrderItem, "id"> & { id?: string }>;
  extraCharges?: Array<Omit<OrderExtraCharge, "id"> & { id?: string }>;
  shippingFee?: number;
  modality: OrderModality;
  table?: string;
  address?: OrderAddress;
  carrier?: string;
  courierName?: string;
  trackingNumber?: string;
  paymentMethod: OrderPaymentMethod;
  paid?: boolean;
  paidWith?: number;
  channel?: OrderChannel;
  conversationId?: string;
  scheduledFor?: string | null;
  urgent?: boolean;
  notes?: string;
  confirmOnCreate?: boolean;
}

export interface TransitionOrderPayload {
  expectedVersion: number;
  toStage: DefaultOrderStage;
  note?: string;
}

export interface UpdateLogisticsPayload {
  expectedVersion: number;
  carrier?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
}

export interface ScheduleOrderPayload {
  expectedVersion: number;
  scheduledFor?: string | null;
}

export interface RecordDeliveryFailurePayload {
  expectedVersion: number;
  motive: OrderDeliveryFailureMotive;
  detail?: string;
  outcome: OrderDeliveryFailureOutcome;
  returnStatus?: ReturnStatus;
  unitsSent?: number;
  unitsRecovered?: number;
  unitsMissing?: number;
  evidence?: string;
}

export interface CloseDeliveryPayload {
  expectedVersion: number;
  receivedAmount?: number;
  recipientName?: string;
  cashCustodian?: string;
  note?: string;
}

export interface RecordPaymentPayload {
  refund?: boolean;
  expectedVersion: number;
  paid: boolean;
  paymentMethod?: OrderPaymentMethod;
  receivedAmount?: number;
  cashCustodian?: string;
  note?: string;
}

export interface CancelOrderPayload {
  expectedVersion: number;
  cause: CancellationCause;
  reason?: string;
}

export interface UpsertAddressPayload {
  phone: string;
  customerName: string;
  address: OrderAddress;
}

export interface OrderWithJournalResponse {
  order: Order;
  journal: PaymentJournalEntry[];
}

export interface CloseDeliveryResponse {
  order: Order;
  journalEntry?: PaymentJournalEntry;
}

export interface RecordPaymentResponse {
  order: Order;
  journalEntry?: PaymentJournalEntry;
}

// ---------------------------------------------------------------------------
// Boundary mappers
// ---------------------------------------------------------------------------

function displayReason(reason: string) {
  return reason === "Confirmation deadline expired" ? "Venció el plazo de confirmación" : reason;
}

function mapOrder(raw: ApiOrderResponse): Order {
  return {
    id: raw.id,
    code: raw.code,
    version: raw.version,
    configVersion: raw.configVersion,
    currency: raw.currency,
    customerName: raw.customerName,
    customerPhone: raw.customerPhone,
    items: raw.items ?? [],
    extraCharges: raw.extraCharges ?? [],
    shippingFee: raw.shippingFee,
    subtotal: raw.subtotal,
    total: raw.total,
    modality: fromBackendModality(raw.modality),
    table: raw.table,
    address: raw.address,
    carrier: raw.carrier,
    courierName: raw.courierName,
    trackingNumber: raw.trackingNumber,
    paymentMethod: raw.paymentMethod,
    paid: raw.paid,
    paidWith: raw.paidWith,
    paymentClosing: raw.paymentClosing,
    channel: raw.channel,
    conversationId: raw.conversationId,
    receiptId: raw.receiptId,
    stage: raw.stage,
    scheduledFor: raw.scheduledFor,
    workflow: raw.workflow,
    urgent: raw.urgent,
    notes: raw.notes,
    cancellation: raw.cancellation && { ...raw.cancellation, reason: displayReason(raw.cancellation.reason) },
    cancellationReason: raw.cancellation && displayReason(raw.cancellation.reason),
    deliveryAttempts: raw.deliveryAttempts ?? [],
    statusHistory: (raw.statusHistory ?? []).map(event => ({
      ...event,
      ...(event.note ? { note: displayReason(event.note) } : {}),
    })),
    automations: [],
    operatorTrail: raw.operatorTrail ?? [],
    deliveredAt: raw.deliveredAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function mapAddress(raw: ApiCustomerAddressResponse): SavedCustomerAddress {
  return {
    id: raw.id,
    phone: raw.phone,
    customerName: raw.customerName,
    address: raw.address,
    updatedAt: raw.updatedAt,
  };
}

function mapPolicy(workspace: ApiWorkspaceResponse): PedidosOperationPolicy | null {
  const raw = workspace.policy;
  if (!raw) return null;
  return {
    ...raw,
    confirmation: workspace.configReady ? {
      mode: workspace.fulfillment.confirmationMode,
      riskThresholdActive: workspace.fulfillment.riskThresholdActive,
      maxShippingCostRisk: workspace.fulfillment.maxShippingCostRisk,
      requireTransferReceipt: workspace.payments.requireTransferReceipt,
    } : undefined,
    modalities: raw.modalities.map(fromBackendModality),
    carriers: raw.carriers.map((carrier) => ({ ...carrier })),
    paymentMethods: [...raw.paymentMethods],
    allowedOrderPaymentMethods: [...raw.allowedOrderPaymentMethods],
  };
}

function mapWorkspace(raw: ApiWorkspaceResponse): PedidosOperationWorkspace {
  return {
    boardLayout: raw.boardLayout ?? null,
    business: raw.business,
    actor: {
      ...raw.actor,
      canCollectCash: raw.actor.role === "admin" || Boolean(raw.actor.canCollectCash),
    },
    configVersion: raw.configVersion,
    configReady: raw.configReady,
    modalities: raw.modalities.map(fromBackendModality),
    onSiteMode: raw.onSiteMode,
    fulfillment: raw.fulfillment,
    payments: raw.payments,
    sla: raw.sla,
    policy: mapPolicy(raw),
    orders: raw.orders.map(mapOrder),
    addresses: raw.addresses.map(mapAddress),
    journal: raw.journal,
  };
}

function serializeCreateOrder(payload: CreateOperationOrderPayload) {
  return {
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    items: payload.items.map((item) => ({
      ...(item.id !== undefined ? { id: item.id } : {}),
      ...(item.productId !== undefined ? { productId: item.productId } : {}),
      name: item.name,
      ...(item.variant !== undefined ? { variant: item.variant } : {}),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      ...(item.image !== undefined ? { image: item.image } : {}),
    })),
    ...(payload.extraCharges !== undefined
      ? {
          extraCharges: payload.extraCharges.map((charge) => ({
            ...(charge.id !== undefined ? { id: charge.id } : {}),
            label: charge.label,
            amount: charge.amount,
          })),
        }
      : {}),
    ...(payload.shippingFee !== undefined ? { shippingFee: payload.shippingFee } : {}),
    modality: toBackendModality(payload.modality),
    ...(payload.table !== undefined ? { table: payload.table } : {}),
    ...(payload.address !== undefined ? { address: payload.address } : {}),
    ...(payload.carrier !== undefined ? { carrier: payload.carrier } : {}),
    ...(payload.courierName !== undefined ? { courierName: payload.courierName } : {}),
    ...(payload.trackingNumber !== undefined ? { trackingNumber: payload.trackingNumber } : {}),
    paymentMethod: payload.paymentMethod,
    ...(payload.paid !== undefined ? { paid: payload.paid } : {}),
    ...(payload.paidWith !== undefined ? { paidWith: payload.paidWith } : {}),
    ...(payload.channel !== undefined ? { channel: payload.channel } : {}),
    ...(payload.conversationId ? { conversationId: payload.conversationId } : {}),
    ...(payload.scheduledFor !== undefined ? { scheduledFor: payload.scheduledFor } : {}),
    ...(payload.urgent !== undefined ? { urgent: payload.urgent } : {}),
    ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
    ...(payload.confirmOnCreate !== undefined ? { confirmOnCreate: payload.confirmOnCreate } : {}),
  };
}

// ---------------------------------------------------------------------------
// Transport helper
// ---------------------------------------------------------------------------

async function call<T>(
  path: string,
  token: string | null,
  init: { method?: string; json?: unknown; idempotencyKey?: string; form?: FormData; blob?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: init.method ?? "GET",
      credentials: token ? "include" : "omit",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
      },
      body: init.form ?? (init.json === undefined ? undefined : JSON.stringify(init.json)),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    throw new PedidosOperationApiError(
      aborted ? "timeout" : "network",
      null,
      aborted ? "The service took too long to respond" : "Could not reach the service",
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = ((await response.json().catch(() => null)) as ErrorBody | null) ?? {};
    const text = Array.isArray(body.message)
      ? body.message.join(", ")
      : (body.message ?? response.statusText);
    throw new PedidosOperationApiError(
      kindOf(response.status, body.code),
      response.status,
      text,
      body.fields ?? {},
      body.code ?? null,
    );
  }

  if (response.status === 204) return undefined as T;
  if (init.blob) return (await response.blob()) as T;
  return (await response.json()) as T;
}

const root = (businessId: string, role: PedidosOperationRole) =>
  `/pedidos/businesses/${encodeURIComponent(businessId)}/operation/${encodeURIComponent(role)}`;

// ---------------------------------------------------------------------------
// API interface & singleton implementation
// ---------------------------------------------------------------------------

export interface PedidosOperationApi {
  getWorkspace(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
  ): Promise<PedidosOperationWorkspace>;
  saveBoardLayout(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    input: { expectedVersion: number; columns: OrderColumn[] },
  ): Promise<OrderBoardLayout>;
  listOrders(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
  ): Promise<Order[]>;
  getOrder(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
  ): Promise<OrderWithJournalResponse>;
  verifyOrderCreation(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    idempotencyKey: string,
  ): Promise<Order | null>;
  createOrder(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    payload: CreateOperationOrderPayload,
    idempotencyKey: string,
  ): Promise<Order>;
  transitionOrder(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: TransitionOrderPayload,
  ): Promise<Order>;
  updateLogistics(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: UpdateLogisticsPayload,
  ): Promise<Order>;
  scheduleOrder(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: ScheduleOrderPayload,
  ): Promise<Order>;
  recordDeliveryFailure(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: RecordDeliveryFailurePayload,
  ): Promise<Order>;
  closeDelivery(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: CloseDeliveryPayload,
    idempotencyKey: string,
  ): Promise<CloseDeliveryResponse>;
  recordPayment(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: RecordPaymentPayload,
    idempotencyKey: string,
  ): Promise<RecordPaymentResponse>;
  cancelOrder(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId: string,
    payload: CancelOrderPayload,
  ): Promise<Order>;
  listAddresses(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    phone?: string,
  ): Promise<SavedCustomerAddress[]>;
  upsertAddress(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    payload: UpsertAddressPayload,
  ): Promise<SavedCustomerAddress>;
  listJournal(
    token: string,
    businessId: string,
    role: PedidosOperationRole,
    orderId?: string,
  ): Promise<PaymentJournalEntry[]>;
}

export const pedidosOperationApi: PedidosOperationApi = {
  getWorkspace: async (token, businessId, role) =>
    mapWorkspace(await call<ApiWorkspaceResponse>(root(businessId, role), token)),
  saveBoardLayout: (token, businessId, role, input) =>
    call<OrderBoardLayout>(`${root(businessId, role)}/board-layout`, token, { method: "PUT", json: input }),

  listOrders: async (token, businessId, role) =>
    (await call<ApiOrderResponse[]>(`${root(businessId, role)}/orders`, token)).map(mapOrder),

  getOrder: async (token, businessId, role, orderId) => {
    const raw = await call<{ order: ApiOrderResponse; journal: PaymentJournalEntry[] }>(
      `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}`,
      token,
    );
    return { order: mapOrder(raw.order), journal: raw.journal };
  },

  verifyOrderCreation: async (token, businessId, role, idempotencyKey) => {
    const { order } = await call<{ order: ApiOrderResponse | null }>(
      `${root(businessId, role)}/orders/creation-status`, token, { idempotencyKey },
    );
    return order === null ? null : mapOrder(order);
  },

  createOrder: async (token, businessId, role, payload, idempotencyKey) =>
    mapOrder(
      await call<ApiOrderResponse>(`${root(businessId, role)}/orders`, token, {
        method: "POST",
        json: serializeCreateOrder(payload),
        idempotencyKey,
      }),
    ),

  transitionOrder: async (token, businessId, role, orderId, payload) =>
    mapOrder(
      await call<ApiOrderResponse>(
        `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/stage`,
        token,
        { method: "PATCH", json: payload },
      ),
    ),

  updateLogistics: async (token, businessId, role, orderId, payload) =>
    mapOrder(
      await call<ApiOrderResponse>(
        `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/logistics`,
        token,
        { method: "PATCH", json: payload },
      ),
    ),

  scheduleOrder: async (token, businessId, role, orderId, payload) =>
    mapOrder(
      await call<ApiOrderResponse>(
        `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/schedule`,
        token,
        { method: "PATCH", json: payload },
      ),
    ),

  recordDeliveryFailure: async (token, businessId, role, orderId, payload) =>
    mapOrder(
      await call<ApiOrderResponse>(
        `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/delivery-failures`,
        token,
        { method: "POST", json: payload },
      ),
    ),

  closeDelivery: async (token, businessId, role, orderId, payload, idempotencyKey) => {
    const raw = await call<{ order: ApiOrderResponse; journalEntry?: PaymentJournalEntry }>(
      `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/close-delivery`,
      token,
      { method: "POST", json: payload, idempotencyKey },
    );
    return { order: mapOrder(raw.order), journalEntry: raw.journalEntry };
  },

  recordPayment: async (token, businessId, role, orderId, payload, idempotencyKey) => {
    const raw = await call<{ order: ApiOrderResponse; journalEntry?: PaymentJournalEntry }>(
      `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/payment`,
      token,
      { method: "POST", json: payload, idempotencyKey },
    );
    return {
      order: mapOrder(raw.order),
      ...(raw.journalEntry ? { journalEntry: raw.journalEntry } : {}),
    };
  },

  cancelOrder: async (token, businessId, role, orderId, payload) =>
    mapOrder(
      await call<ApiOrderResponse>(
        `${root(businessId, role)}/orders/${encodeURIComponent(orderId)}/cancel`,
        token,
        { method: "POST", json: payload },
      ),
    ),

  listAddresses: async (token, businessId, role, phone) => {
    const query = phone?.trim() ? `?phone=${encodeURIComponent(phone.trim())}` : "";
    return (
      await call<ApiCustomerAddressResponse[]>(`${root(businessId, role)}/addresses${query}`, token)
    ).map(mapAddress);
  },

  upsertAddress: async (token, businessId, role, payload) =>
    mapAddress(
      await call<ApiCustomerAddressResponse>(`${root(businessId, role)}/addresses`, token, {
        method: "PUT",
        json: payload,
      }),
    ),

  listJournal: async (token, businessId, role, orderId) => {
    const query = orderId?.trim() ? `?orderId=${encodeURIComponent(orderId.trim())}` : "";
    return call<PaymentJournalEntry[]>(`${root(businessId, role)}/journal${query}`, token);
  },
};

export interface PedidosOperationSession {
  role: PedidosOperationRole;
  withToken: <T>(call: (token: string) => Promise<T>) => Promise<T>;
}

function mapIncident(raw: Incident): Incident {
  const motive = DELIVERY_FAILURE_MOTIVES.find(item => item.id === raw.motive)?.label ?? raw.reason;
  return {
    ...raw,
    reason: [motive, raw.detail].filter(Boolean).join(" — "),
    carrier: raw.carrier || "Envío propio",
    city: raw.city || "Sin ciudad",
    address: raw.address || "Sin dirección registrada",
  };
}

export function incidentsApi(businessId: string, session: PedidosOperationSession) {
  const base = root(businessId, session.role) + "/incidents";
  const request = <T>(path: string, method = "GET", json?: unknown) =>
    session.withToken(token => call<T>(base + path, token, { method, json }));
  const change = async (id: string, action: "open" | "resolve", payload: object) => {
    const result = await request<{ incident: Incident; order: ApiOrderResponse }>(
      "/" + encodeURIComponent(id) + "/" + action, action === "open" ? "PATCH" : "POST", payload,
    );
    return { incident: mapIncident(result.incident), order: mapOrder(result.order) };
  };
  return {
    list: async () => (await request<Incident[]>("")).map(mapIncident),
    get: async (id: string) => mapIncident(await request<Incident>("/" + encodeURIComponent(id))),
    open: (id: string, expectedVersion: number) => change(id, "open", { expectedVersion }),
    resolve: (id: string, expectedVersion: number, data: ResolutionInput) =>
      change(id, "resolve", {
        expectedVersion,
        resolution: data.resolution,
        notes: data.notes.trim(),
        recipientName: data.recipientName?.trim(),
        recipientPhone: data.recipientPhone?.trim() || undefined,
        retryDate: data.resolution === "date" ? data.retryDate : undefined,
        newAddress: data.resolution === "new_address" || data.resolution === "change_city"
          ? data.newAddress?.trim() || undefined : undefined,
        newCity: data.resolution === "change_city" ? data.newCity?.trim() : undefined,
      }),
  };
}

export function makeIdempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export interface PickupWorkspace {
  pickups: Pickup[];
  schedules: RecurringPickup[];
}

export const pickupsApi = {
  list(token: string, businessId: string, role: PedidosOperationRole) {
    return call<PickupWorkspace>(`${root(businessId, role)}/pickups`, token);
  },

  create(token: string, businessId: string, role: PedidosOperationRole, input: PickupInput, idempotencyKey: string) {
    return call<Pickup>(`${root(businessId, role)}/pickups`, token, {
      method: "POST",
      json: { ...input, packages: Number(input.packages) },
      idempotencyKey,
    });
  },

  updateStatus(
    token: string, businessId: string, role: PedidosOperationRole, id: string,
    input: { status: PickupStatus; note?: string },
  ) {
    return call<Pickup>(`${root(businessId, role)}/pickups/${encodeURIComponent(id)}/status`, token, {
      method: "PATCH",
      json: input,
    });
  },

  saveSchedule(token: string, businessId: string, role: PedidosOperationRole, input: RecurringPickupInput, id?: string) {
    const path = `${root(businessId, role)}/pickups/schedules`;
    return call<RecurringPickup>(id ? `${path}/${encodeURIComponent(id)}` : path, token, {
      method: id ? "PUT" : "POST",
      json: { ...input, packages: Number(input.packages) },
    });
  },

  setActive(token: string, businessId: string, role: PedidosOperationRole, id: string, enabled: boolean) {
    return call<RecurringPickup>(`${root(businessId, role)}/pickups/schedules/${encodeURIComponent(id)}/active`, token, {
      method: "PATCH",
      json: { enabled },
    });
  },
};

export interface CatalogSnapshot {
  version: number;
  products: CatalogProduct[];
}

export interface CatalogWorkspace extends CatalogSnapshot {
  draftVersion: number;
  draftProducts: CatalogProduct[];
  folders: string[];
  files: CatalogFileEntry[];
}

export function catalogImageUrl(url: string): string {
  return url.startsWith("/pedidos/storefront/") ? BASE_URL + url : url;
}

export interface Storefront extends CatalogSnapshot {
  name: string;
  currency: string;
  profile: OrdersProfileId;
  policyVersion: number;
  modalities: BackendOrderModality[];
  shippingPricingMode: ShippingPricingMode;
  flatShippingFee: number;
  freeShippingThreshold: number;
}

export interface StorefrontReceipt {
  id: string;
  code: string;
  total: number;
  currency: string;
}

export interface StorefrontOrder {
  catalogVersion: number;
  policyVersion: number;
  customerName: string;
  customerPhone: string;
  address?: string;
  modality: "delivery" | "pickup";
  promotion: boolean;
  items: { productId: string; quantity: number; variant?: string }[];
}

const catalogPath = (id: string) => `/pedidos/businesses/${encodeURIComponent(id)}/catalog`;
const shopPath = (id: string) => `/pedidos/storefront/${encodeURIComponent(id)}`;

export const catalogApi = {
  get: (id: string, token: string) => call<CatalogWorkspace>(catalogPath(id), token),
  saveDraft: (id: string, token: string, json: { draftVersion: number; products: CatalogProduct[]; folders: string[] }) =>
    call<CatalogWorkspace>(catalogPath(id) + "/draft", token, { method: "PUT", json }),
  publish: (id: string, token: string, json: CatalogSnapshot & { draftVersion: number }) =>
    call<CatalogWorkspace>(catalogPath(id), token, { method: "PUT", json }),
  upload: (id: string, token: string, file: File, folder: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("folder", folder);
    return call<CatalogFileEntry>(catalogPath(id) + "/files", token, { method: "POST", form });
  },
  file: (id: string, token: string, fileId: string) =>
    call<Blob>(catalogPath(id) + "/files/" + encodeURIComponent(fileId), token, { blob: true }),
  deleteFile: (id: string, token: string, fileId: string) =>
    call<void>(catalogPath(id) + "/files/" + encodeURIComponent(fileId), token, { method: "DELETE" }),
  storefront: (id: string) => call<Storefront>(shopPath(id), null),
  order: (id: string, json: StorefrontOrder, idempotencyKey: string) =>
    call<StorefrontReceipt>(shopPath(id) + "/orders", null, { method: "POST", json, idempotencyKey }),
  checkout: (id: string, receiptId: string) =>
    call<StorefrontReceipt & { businessName: string }>(shopPath(id) + "/orders/" + encodeURIComponent(receiptId), null),
};

export interface ConversationSession {
  role: PedidosOperationRole;
  withToken: <T>(call: (token: string) => Promise<T>) => Promise<T>;
}

export interface InboundMessage {
  operationId?: string;
  channel: ConversationChannel;
  name?: string;
  phone: string;
  lid?: string;
  address?: string;
  text: string;
}

export type ConversationAction =
  | { action: "takeOver" | "returnToBot" | "requestHuman" | "close" | "reopen" | "markRead" | "markUnread" | "toggleStar" }
  | { action: "assign"; operatorId: string }
  | { action: "saveContactNotes"; notes: string }
  | { action: "pipelineOverride"; pipelineOverride: PipelineOverrideEntry | null }
  | { action: "crmStageOverride"; crmStageOverride: CrmStageId | null };

export function conversationsApi(businessId: string, session: ConversationSession) {
  const base = `${root(businessId, session.role)}/conversations`;
  const request = <T>(path: string, method = "GET", json?: unknown) =>
    session.withToken(token => call<T>(base + path, token, { method, json }));
  return {
    list: () => request<{ conversations: Conversation[]; channelConfig: ChannelConfigState; layout: PipelineLayout | null; assistance: AssistanceSettings; owners: Owner[]; timezone: string }>(""),
    appointments: () => request<{ appointments: PipelineAppointment[] | null }>("/pipeline/appointments"),
    setAppointment: (opportunityId: string, appointmentId: string, linked: boolean) =>
      request<{ appointments: PipelineAppointment[] | null }>("/pipeline/appointments", "PUT", { opportunityId, appointmentId, linked }),
    publishLayout: (expectedVersion: number, stages: StageStyle[]) =>
      request<PipelineLayout>("/pipeline", "PUT", { expectedVersion, stages }),
    setAssistance: (expectedVersion: number, enabled: boolean, rules?: AssistanceSettings["rules"]) =>
      request<AssistanceSettings>("/pipeline/assistance", "PUT", { expectedVersion, enabled, rules }),
    opportunity: (id: string, command: OpportunityCommand) =>
      request<Conversation>(`/${encodeURIComponent(id)}/opportunities/actions`, "POST", command),
    inbound: (input: InboundMessage) => request<Conversation>("/inbound", "POST", input),
    message: (id: string, text: string, isInternalNote: boolean) =>
      request<Conversation>(`/${encodeURIComponent(id)}/messages`, "POST", { text, isInternalNote }),
    state: (id: string, input: ConversationAction) =>
      request<Conversation>(`/${encodeURIComponent(id)}/state`, "PATCH", input),
    receipt: (orderId: string, text: string, conversationId?: string) =>
      request<Conversation>("/order-receipt", "POST", { orderId, text, conversationId }),
    orderEvent: (orderId: string, eventType: OrderNotificationEventType) =>
      request<Conversation>("/order-event", "POST", { orderId, eventType }),
    configure: (patch: Partial<ChannelConfigState>) =>
      request<ChannelConfigState>("/config", "PUT", patch),
  };
}

export type ConversationsApi = ReturnType<typeof conversationsApi>;
