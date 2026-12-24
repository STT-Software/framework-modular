import { merchandiseTotals, moneyDifference, orderTotal, roundMoney } from "../domain/money";
import { makeAutoObservable, runInAction } from "mobx";
import { getOrderPermissions } from "../domain/permissions";
import { AccessError } from "@/modules/business-access/public";
import type {
  CancellationStage,
  OrderOperatorStage,
  OrdersProfileId,
  OutOfHoursPolicy,
} from "../../types";
import {
  pedidosOperationApi,
  makeIdempotencyKey,
  PedidosOperationApiError,
  type PedidosOperationApi,
  type PedidosOperationWorkspace,
  type PedidosOperationPolicy,
  type PedidosOperationRole,
} from "../../api/pedidosOperationApi";
import type { Carrier } from "../domain/carrierDirectory";
import {
  getProfilePreset,
  readActiveBusinessProfile,
} from "../domain/profilePresets";
import {
  getDefaultCarrier,
  getEnabledCarriers,
  getFavoriteCarrier,
  carrierPreferencesFromPolicy,
  type CarrierPreferences,
} from "../domain/carrierSelection";
import {
  formatDeliveryIncidentNote,
  type DeliveryFailureOutcome,
} from "../domain/incidentDomain";
import {
  CANCELLATION_CAUSE_LABELS,
  canOperatorMoveTo,
  DEFAULT_ACTIVE_COLUMNS,
  formatCOP,
  nextOrderStage,
  STAGE_LABELS,
  type CancellationCause,
  type CreateOrderInput,
  type DefaultOrderStage,
  type Order,
  type OrderAddress,
  type OrderColumn,
  type OrderDeliveryAttempt,
  type OrderDeliveryFailureMotive,
  type OrderExtraCharge,
  type OrderItem,
  type OrderPaymentMethod,
  type OrderStage,
  type PaymentJournalEntry,
  type ReturnStatus,
  type SavedCustomerAddress,
} from "../domain/order";

const BACKEND_STAGES = new Set<DefaultOrderStage>([
  "new",
  "confirmed",
  "preparing",
  "ready",
  "in_transit",
  "delivered",
  "cancelled",
]);

const CUSTOM_COLUMN_COLORS = [
  "#0EA5E9",
  "#EC4899",
  "#14B8A6",
  "#6366F1",
  "#F97316",
  "#84CC16",
];

export interface OrdersStoreServerContext {
  role: PedidosOperationRole;
  actorId?: string;
  getToken?: () => string | null;
  withToken?: <T>(call: (token: string) => Promise<T>) => Promise<T>;
  api?: PedidosOperationApi;
}

export interface DeliverOrderOptions {
  recipientName?: string;
  receivedAmount?: number;
  cashCustodian?: string;
  note?: string;
  expectedVersion?: number;
}

export interface CancelOrderInputPayload {
  cause: CancellationCause;
  reason?: string;
}

export interface DeliveryFailureInputPayload {
  motive: OrderDeliveryFailureMotive;
  motiveLabel?: string;
  detail?: string;
  outcome: DeliveryFailureOutcome;
  returnStatus?: ReturnStatus;
  unitsSent?: number;
  unitsRecovered?: number;
  unitsMissing?: number;
  evidence?: string;
}

export interface PaymentOptions {
  action?: "charge" | "reversal" | "refund";
  expectedVersion?: number;
  receivedAmount?: number;
  paymentMethod?: OrderPaymentMethod;
  cashCustodian?: string;
  note?: string;
}

export type CreateOrderResult =
  | { ok: true; order: Order }
  | { ok: false; error: string };

export type OrderMutationResult = {
  ok: boolean;
  error?: string;
  order?: Order;
  journalEntry?: PaymentJournalEntry;
  uncertain?: boolean;
};

interface PendingPaymentVerification {
  orderId: string;
  idempotencyKey: string;
  expectedVersion: number;
  targetPaid: boolean;
  options?: PaymentOptions;
}

const UNCERTAIN_PAYMENT_MESSAGE =
  "No recibimos confirmación del servidor. El pago puede estar ya registrado; estamos verificando su estado antes de cobrar de nuevo.";

function isUncertainMutationError(error: unknown): boolean {
  if (error instanceof PedidosOperationApiError) {
    return (
      error.kind === "network" ||
      error.kind === "timeout" ||
      error.kind === "server" ||
      (error.status !== null && error.status >= 500)
    );
  }
  if (error instanceof AccessError) {
    return error.kind === "network" || error.kind === "timeout";
  }
  return true;
}

export type BulkCancelResult = {
  ok: boolean;
  cancelledIds: string[];
  errors: string[];
};

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function readStorage<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted-mode errors.
  }
}

type ColumnResult = { ok: boolean; error?: string; conflict?: boolean };

function columnKey(label: string): string {
  return label.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function isBackendStage(stage: OrderStage): stage is DefaultOrderStage {
  return BACKEND_STAGES.has(stage as DefaultOrderStage);
}

function translateForbiddenError(error: PedidosOperationApiError): string {
  const msg = error.message.toLowerCase();
  if (msg.includes("cash permission")) {
    return "Requiere permiso de caja otorgado por el administrador.";
  }
  if (msg.includes("before confirmation")) {
    return "La política actual solo permite a operadores cancelar pedidos antes de confirmarlos.";
  }
  if (msg.includes("before preparation")) {
    return "La política actual solo permite a operadores cancelar pedidos antes de iniciar la preparación.";
  }
  if (msg.includes("cancellation policy")) {
    return "Según la política del negocio, solo el administrador puede cancelar pedidos.";
  }
  if (msg.includes("administrator") && msg.includes("cancel")) {
    return "Solo el administrador puede cancelar un pedido en camino.";
  }
  if (msg.includes("revoked")) {
    return "Tu acceso operativo a Pedidos fue revocado.";
  }
  if (msg.includes("dispatch")) {
    return "Necesitas permiso en la etapa de Despacho para realizar esta acción.";
  }
  if (msg.includes("confirmation")) {
    return "Necesitas permiso en la etapa de Confirmación para realizar esta acción.";
  }
  if (msg.includes("preparation")) {
    return "Necesitas permiso en la etapa de Preparación para realizar esta acción.";
  }
  return "No tienes permiso para realizar esta operación.";
}

function translateTransitionError(error: PedidosOperationApiError): string {
  const msg = error.message.toLowerCase();
  if (msg.includes("requires reconciliation")) {
    return "Los movimientos de Caja no coinciden con el pedido. Revisa el historial antes de continuar.";
  }
  if (msg.includes("already paid")) return "Este pedido ya está pagado. Actualiza para ver el comprobante.";
  if (msg.includes("no pending refund")) return "El pedido ya no tiene un reembolso pendiente. Actualiza el historial.";
  if (msg.includes("deadline expired")) return "Venció el plazo de confirmación. Actualiza el tablero.";
  if (msg.includes("scheduled order")) return "Activa el pedido programado antes de cambiar de etapa.";
  if (msg.includes("prepayment")) {
    return "Este negocio exige pago confirmado antes de iniciar la preparación.";
  }
  if (msg.includes("terminal")) {
    return "Este pedido ya está cerrado y no se puede modificar.";
  }
  if (msg.includes("delivery failure")) {
    return "Para devolver un pedido en camino a Listo debes reportar una novedad de entrega.";
  }
  if (msg.includes("delivery closing")) {
    return "Usa Confirmar entrega para generar el comprobante.";
  }
  if (msg.includes("only delivery orders")) {
    return "Solo los pedidos a domicilio pasan por la etapa En camino.";
  }
  if (msg.includes("already in transit")) {
    return "No puedes reprogramar un pedido que ya está en camino.";
  }
  if (msg.includes("cancelled order")) {
    return "No se puede registrar pago sobre un pedido cancelado.";
  }
  return "Este cambio de estado no está permitido para el pedido actual.";
}

function translateValidationError(error: PedidosOperationApiError): string {
  const fields = error.fields;
  if (fields.note?.length) return "Escribe el motivo del movimiento (máximo 300 caracteres).";
  if (fields.receivedAmount?.length) {
    return "El monto recibido debe ser mayor o igual al total del pedido.";
  }
  if (fields.scheduledFor?.length) {
    return "La fecha y hora programada debe ser futura.";
  }
  if (fields.reason?.length) {
    return "Describe el motivo de la cancelación para continuar.";
  }
  if (fields["address.street"]?.length) {
    return "Los pedidos a domicilio requieren una dirección de entrega.";
  }
  if (fields.conversationId?.length) {
    return "El teléfono debe coincidir con el del chat de origen. Para otro contacto, crea el pedido desde Pedidos.";
  }
  if (fields.customerPhone?.length || fields.phone?.length) {
    return "Ingresa un número de teléfono válido (mínimo 7 dígitos).";
  }
  if (fields.customerName?.length) {
    return "Ingresa un nombre de cliente válido (mínimo 2 caracteres).";
  }
  if (fields.items?.length) {
    return "Agrega al menos un producto válido al pedido.";
  }
  return "Revisa los datos ingresados e inténtalo de nuevo.";
}

function translateOperationError(error: unknown): string {
  if (error instanceof PedidosOperationApiError) {
    if (error.kind === "timeout" || error.kind === "network") {
      return "No pudimos conectar con el servidor de Pedidos. Inténtalo de nuevo.";
    }
    if (error.kind === "session-expired" || error.status === 401) {
      return "Tu sesión expiró. Vuelve a iniciar sesión para continuar.";
    }
    if (error.status === 403 || error.code === "pedidos-operation-forbidden") {
      return translateForbiddenError(error);
    }
    if (error.status === 404 || error.code === "pedidos-order-not-found") {
      return "El pedido ya no existe o no está disponible.";
    }
    if (error.status === 409) {
      if (error.code === "stale-order" || error.code === "concurrent-change") {
        return "El pedido cambió en otro dispositivo. Actualizamos la vista.";
      }
      if (error.code === "invalid-order-transition") {
        return translateTransitionError(error);
      }
      if (error.code === "pedidos-out-of-hours") {
        return "El negocio se encuentra fuera de horario. Programa el pedido para una fecha futura.";
      }
      if (error.code === "idempotency-key-reused") {
        return "Esta operación ya fue procesada con otros datos. Actualiza la vista.";
      }
      return "Hubo un conflicto al actualizar el pedido. Actualiza la vista e inténtalo de nuevo.";
    }
    if (error.status === 400 || error.code === "invalid-pedidos-data") {
      return translateValidationError(error);
    }
    return "No pudimos completar la operación en el servidor. Inténtalo de nuevo.";
  }
  if (error instanceof AccessError) {
    if (error.kind === "session-expired") {
      return "Tu sesión expiró. Vuelve a iniciar sesión para continuar.";
    }
    if (error.kind === "network" || error.kind === "timeout") {
      return "No pudimos conectar con el servidor de Pedidos. Inténtalo de nuevo.";
    }
    return "No tienes acceso para realizar esta acción.";
  }
  return "Ocurrió un error inesperado al comunicarse con el servidor.";
}

export class OrdersStore {
  orders: Order[] = [];
  columns: OrderColumn[] = [];
  boardLayoutVersion = 0;
  savingBoardLayout = false;
  private boardProfile: OrdersProfileId;
  savedAddresses: SavedCustomerAddress[] = [];
  paymentJournal: PaymentJournalEntry[] = [];
  policy: PedidosOperationPolicy | null = null;
  confirmationMode: PedidosOperationWorkspace["fulfillment"]["confirmationMode"] | null = null;
  actorCanCollectCash = false;
  actorStages: OrderOperatorStage[] = [];
  loading = false;
  saving = false;
  error: string | null = null;
  loaded = false;
  pendingPaymentVerifications = new Map<string, PendingPaymentVerification>();
  creationStatus: "sending" | "unknown" | "checking" | "retry" | null = null;
  creationKeyPersisted = false;
  private creationKey: string | null = null;

  private readonly businessId: string;
  private readonly serverContext?: OrdersStoreServerContext;
  private loadRequestId = 0;
  private readonly inFlightPaymentOrderIds = new Set<string>();

  constructor(
    businessId: string,
    profile?: OrdersProfileId,
    serverContext?: OrdersStoreServerContext,
  ) {
    this.businessId = businessId || "default";
    this.serverContext = serverContext;
    this.boardProfile = profile ?? readActiveBusinessProfile(this.businessId);
    this.actorCanCollectCash = !serverContext || serverContext.role === "admin";
    if (serverContext) {
      try {
        const key = sessionStorage.getItem(this.creationStorageKey);
        if (key && /^[a-zA-Z0-9_-]{8,64}$/.test(key)) {
          this.creationKey = key;
          this.creationKeyPersisted = true;
          this.creationStatus = "unknown";
        }
      } catch {
        // The active store still protects retries when storage is unavailable.
      }
    }

    makeAutoObservable<
      OrdersStore,
      | "businessId"
      | "serverContext"
      | "loadRequestId"
      | "inFlightPaymentOrderIds"
    >(this, {
      businessId: false,
      serverContext: false,
      loadRequestId: false,
      inFlightPaymentOrderIds: false,
    });

    this.load();
    this.applyProfileLabels(this.boardProfile);
  }

  get isServerBacked(): boolean {
    return Boolean(this.serverContext);
  }

  get permissions() {
    return getOrderPermissions(this.serverContext?.role !== "operator", this.actorStages, this.actorCanCollectCash);
  }

  applyProfileLabels(profile: OrdersProfileId): void {
    this.boardProfile = profile;
    if (this.boardLayoutVersion !== 0) return;
    const labels = getProfilePreset(profile).stageLabels;
    this.columns = this.columns.map(column => {
      const { id } = column;
      if (id !== "preparing" && id !== "ready" && id !== "in_transit") return column;
      return { ...column, label: labels[id] ?? column.label };
    });
  }

  isVerifyingPayment(orderId: string): boolean {
    return this.pendingPaymentVerifications.has(orderId);
  }

  clear(): void {
    this.loadRequestId += 1;
    this.inFlightPaymentOrderIds.clear();
    this.pendingPaymentVerifications.clear();
    this.orders = [];
    this.savedAddresses = [];
    this.paymentJournal = [];
    this.policy = null;
    this.confirmationMode = null;
    this.actorCanCollectCash = false;
    this.actorStages = [];
    this.loading = false;
    this.saving = false;
    this.error = null;
    this.loaded = false;
  }

  private get ordersKey(): string {
    return `necto.pedidos.orders.${this.businessId}`;
  }

  private get addressesKey(): string {
    return `necto.pedidos.addresses.${this.businessId}`;
  }

  private get api(): PedidosOperationApi {
    return this.serverContext?.api ?? pedidosOperationApi;
  }

  private async runWithToken<T>(call: (token: string) => Promise<T>): Promise<T> {
    if (!this.serverContext) {
      throw new PedidosOperationApiError(
        "session-expired",
        401,
        "No server transport configured",
      );
    }
    if (this.serverContext.withToken) {
      return this.serverContext.withToken(call);
    }
    const token = this.serverContext.getToken?.();
    if (!token) {
      throw new PedidosOperationApiError(
        "session-expired",
        401,
        "No active access token",
      );
    }
    return call(token);
  }

  private load(): void {
    this.columns = DEFAULT_ACTIVE_COLUMNS.map(column => ({ ...column }));

    if (this.serverContext) {
      this.orders = [];
      this.savedAddresses = [];
      this.paymentJournal = [];
      return;
    }

    const storedOrders = readStorage<Order[]>(this.ordersKey);
    this.orders = Array.isArray(storedOrders)
      ? storedOrders.map((order) => ({
          ...order,
          version: typeof order.version === "number" ? order.version : 1,
          deliveryAttempts: Array.isArray(order.deliveryAttempts)
            ? order.deliveryAttempts
            : [],
          automations: Array.isArray(order.automations) ? order.automations : [],
        }))
      : [];

    const storedAddresses = readStorage<SavedCustomerAddress[]>(this.addressesKey);
    this.savedAddresses = Array.isArray(storedAddresses) ? storedAddresses : [];
    this.paymentJournal = [];
  }

  private applyWorkspaceState(workspace: PedidosOperationWorkspace, previousBoardVersion: number): void {
    const layout = workspace.boardLayout;
    // A GET that started before a successful PUT must not roll the board back.
    if (this.boardLayoutVersion === previousBoardVersion || (layout && layout.version > this.boardLayoutVersion)) {
      this.boardLayoutVersion = layout?.version ?? 0;
      this.columns = layout?.columns ?? DEFAULT_ACTIVE_COLUMNS.map(column => ({ ...column }));
      if (!layout) this.applyProfileLabels(workspace.policy?.profile ?? this.boardProfile);
    }
    this.orders = workspace.orders;
    this.savedAddresses = workspace.addresses;
    this.paymentJournal = workspace.journal;
    this.policy = workspace.policy ?? null;
    this.confirmationMode = workspace.fulfillment?.confirmationMode ?? null;
    this.actorCanCollectCash =
      workspace.actor.role === "admin" || Boolean(workspace.actor.canCollectCash);
    this.actorStages = [...workspace.actor.stages];
    this.pendingPaymentVerifications.clear();
    this.loaded = true;
    this.error = null;
  }

  async loadFromServer(): Promise<void> {
    if (!this.serverContext) {
      runInAction(() => {
        this.loaded = true;
      });
      return;
    }

    const requestId = ++this.loadRequestId;
    runInAction(() => {
      this.loading = true;
      this.error = null;
    });

    try {
      const role = this.serverContext.role;
      const previousBoardVersion = this.boardLayoutVersion;
      const workspace = await this.runWithToken((token) =>
        this.api.getWorkspace(token, this.businessId, role),
      );
      if (requestId !== this.loadRequestId) return;
      runInAction(() => {
        this.applyWorkspaceState(workspace, previousBoardVersion);
      });
    } catch (error) {
      if (requestId !== this.loadRequestId) return;
      runInAction(() => {
        this.error = translateOperationError(error);
      });
    } finally {
      if (requestId === this.loadRequestId) {
        runInAction(() => {
          this.loading = false;
        });
      }
    }
  }

  private persistOrders(): void {
    if (this.serverContext) return;
    writeStorage(this.ordersKey, this.orders);
  }

  private persistAddresses(): void {
    if (this.serverContext) return;
    writeStorage(this.addressesKey, this.savedAddresses);
  }

  syncIncidentOrder(updated: Order): void {
    if ((this.byId(updated.id)?.version ?? 0) > updated.version) return;
    this.replaceOrder(updated);
    if (this.loading) void this.loadFromServer();
  }

  private replaceOrder(updated: Order): void {
    // The board and list memoize their counts and filters by array identity.
    const orders = this.orders.slice();
    const idx = orders.findIndex((order) => order.id === updated.id);
    if (idx >= 0) {
      orders[idx] = {
        ...updated,
        automations: updated.automations.length > 0 ? updated.automations : orders[idx].automations,
      };
    } else {
      orders.unshift(updated);
    }
    this.orders = orders;
  }

  private async loadCreationReceipt(order: Order): Promise<void> {
    if (!this.serverContext || !order.paid || !this.actorCanCollectCash) return;
    const { role } = this.serverContext;
    try {
      const entries = await this.runWithToken(token => this.api.listJournal(token, this.businessId, role, order.id));
      runInAction(() => {
        if (!this.actorCanCollectCash || !this.byId(order.id)) return;
        for (const entry of entries) this.prependJournalEntry(entry);
      });
    } catch {
      // The next workspace refresh also retrieves the journal. The sale is already confirmed.
    }
  }

  private prependJournalEntry(entry?: PaymentJournalEntry): void {
    if (!entry) return;
    if (this.paymentJournal.some((existing) => existing.id === entry.id)) return;
    this.paymentJournal.unshift(entry);
  }

  private upsertLocalAddressRecord(record: SavedCustomerAddress): void {
    const normalized = normalizePhone(record.phone);
    const street = record.address.street.trim().toLowerCase();
    const existingIndex = this.savedAddresses.findIndex(
      (entry) =>
        entry.id === record.id ||
        (normalizePhone(entry.phone) === normalized &&
          entry.address.street.trim().toLowerCase() === street),
    );
    if (existingIndex >= 0) {
      this.savedAddresses.splice(existingIndex, 1);
    }
    this.savedAddresses.unshift(record);
  }

  private handleServerMutationError(error: unknown): { ok: false; error: string } {
    if (
      error instanceof PedidosOperationApiError &&
      error.status === 409 &&
      (error.code === "stale-order" || error.code === "concurrent-change")
    ) {
      void this.loadFromServer();
      return {
        ok: false,
        error: "El pedido cambió en otro dispositivo. Actualizamos la vista.",
      };
    }
    return {
      ok: false,
      error: translateOperationError(error),
    };
  }

  private nextOrderCode(): string {
    const highest = this.orders.reduce((max, order) => {
      const numeric = Number(order.code.replace(/\D/g, ""));
      return Number.isFinite(numeric) && numeric > max ? numeric : max;
    }, 0);
    return `P-${String(highest + 1).padStart(3, "0")}`;
  }

  private stageLabel(stage: OrderStage): string {
    const column = this.columns.find((col) => col.id === stage);
    if (column) return column.label;
    return STAGE_LABELS[stage] ?? stage;
  }

  private buildAutomationForStage(order: Order, stage: OrderStage): string | null {
    const firstName = order.customerName.trim().split(/\s+/)[0] || "cliente";
    switch (stage) {
      case "confirmed":
        return `Hola ${firstName}, tu pedido ${order.code} fue confirmado y pronto pasará a preparación.`;
      case "preparing":
        return `¡Manos a la obra! Estamos preparando tu pedido ${order.code}.`;
      case "ready":
        return order.modality === "pickup"
          ? `Tu pedido ${order.code} ya está listo para recoger en tienda.`
          : `Tu pedido ${order.code} está listo para despacho.`;
      case "in_transit":
        return order.carrier && order.trackingNumber
          ? `Tu pedido ${order.code} va en camino con ${order.carrier} (guía ${order.trackingNumber}).`
          : `Tu pedido ${order.code} va en camino hacia tu dirección.`;
      case "delivered":
        return `¡Pedido ${order.code} entregado! Gracias por comprar con nosotros.`;
      case "cancelled":
        return `Tu pedido ${order.code} fue cancelado. Si necesitas ayuda, escríbenos por este chat.`;
      default:
        return null;
    }
  }

  // -------------------------------------------------------------------------
  // Computed views
  // -------------------------------------------------------------------------

  get scheduledOrders(): Order[] {
    return this.orders
      .filter(
        (order) =>
          Boolean(order.scheduledFor) &&
          order.stage !== "delivered" &&
          order.stage !== "cancelled",
      )
      .sort((a, b) =>
        (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""),
      );
  }

  get activeOrders(): Order[] {
    return this.orders.filter(
      (order) =>
        !order.scheduledFor &&
        order.stage !== "delivered" &&
        order.stage !== "cancelled",
    );
  }

  get closedOrders(): Order[] {
    return this.orders.filter(
      (order) => order.stage === "delivered" || order.stage === "cancelled",
    );
  }

  get effectiveCarrierPreferences(): CarrierPreferences {
    return carrierPreferencesFromPolicy(this.policy);
  }

  get enabledCarriers(): Carrier[] {
    return getEnabledCarriers(this.effectiveCarrierPreferences);
  }

  get favoriteCarrier(): Carrier | null {
    return getFavoriteCarrier(this.effectiveCarrierPreferences);
  }

  get defaultCarrier(): Carrier | null {
    return getDefaultCarrier(this.effectiveCarrierPreferences);
  }

  get allowedPaymentMethods(): OrderPaymentMethod[] {
    if (this.policy && this.policy.allowedOrderPaymentMethods.length > 0) {
      return [...this.policy.allowedOrderPaymentMethods];
    }
    return ["transfer", "cash", "card", "cod"];
  }

  get requirePrepaymentBeforePrep(): boolean {
    return Boolean(this.policy?.requirePrepaymentBeforePrep);
  }

  get cancellationLimit(): CancellationStage {
    return this.policy?.cancellationLimit ?? "before_dispatch";
  }

  get outOfHoursPolicy(): OutOfHoursPolicy {
    return this.policy?.outOfHoursPolicy ?? "schedule";
  }

  get isBusinessOpen(): boolean {
    return this.policy ? this.policy.openNow : true;
  }

  canOperatorCancel(order: Pick<Order, "stage">, isAdmin: boolean, stages: readonly OrderOperatorStage[] = this.actorStages): boolean {
    if (order.stage === "delivered" || order.stage === "cancelled") {
      return false;
    }
    if (isAdmin) {
      return true;
    }
    if (!stages.includes("confirmation")) return false;
    if (order.stage === "in_transit") {
      return false;
    }
    switch (this.cancellationLimit) {
      case "never":
        return false;
      case "before_confirmation":
        return order.stage === "new";
      case "before_preparation":
        return order.stage === "new" || order.stage === "confirmed";
      case "before_dispatch":
      default:
        return true;
    }
  }

  cancellationBlockReason(order: Pick<Order, "stage">, isAdmin: boolean, stages: readonly OrderOperatorStage[] = this.actorStages): string | null {
    if (this.canOperatorCancel(order, isAdmin, stages)) return null;
    if (order.stage === "delivered" || order.stage === "cancelled") {
      return "Este pedido ya está cerrado y no se puede cancelar.";
    }
    if (order.stage === "in_transit") {
      return "Solo el administrador puede cancelar un pedido en camino.";
    }
    if (!isAdmin && !stages.includes("confirmation")) return "Necesitas la etapa de Confirmación para cancelar pedidos.";
    switch (this.cancellationLimit) {
      case "never":
        return "Según la política del negocio, solo el administrador puede cancelar pedidos.";
      case "before_confirmation":
        return "La política actual solo permite a operadores cancelar pedidos antes de confirmarlos.";
      case "before_preparation":
        return "La política actual solo permite a operadores cancelar pedidos antes de iniciar la preparación.";
      default:
        return "No tienes permiso para cancelar este pedido en su etapa actual.";
    }
  }

  // -------------------------------------------------------------------------
  // Lookups
  // -------------------------------------------------------------------------

  byId(id: string): Order | undefined {
    return this.orders.find((order) => order.id === id);
  }

  byCode(code: string): Order | undefined {
    const needle = code.trim().toLowerCase();
    return this.orders.find((order) => order.code.trim().toLowerCase() === needle);
  }

  // -------------------------------------------------------------------------
  // Order mutations
  // -------------------------------------------------------------------------

  private get creationStorageKey(): string {
    return `pedidos:manual-order:${this.businessId}:${this.serverContext?.role}:${this.serverContext?.actorId ?? ""}`;
  }

  private finishCreation(): void {
    try {
      if (sessionStorage.getItem(this.creationStorageKey) === this.creationKey) {
        sessionStorage.removeItem(this.creationStorageKey);
      }
    } catch {
      // An unavailable session store must not turn a confirmed sale into a failure.
    }
    this.creationKey = null;
    this.creationKeyPersisted = false;
    this.creationStatus = null;
  }

  async verifyOrderCreation(): Promise<CreateOrderResult> {
    const key = this.creationKey;
    if (!key || !this.serverContext || this.creationStatus !== "unknown") {
      return { ok: false, error: "No hay un pedido pendiente de verificación." };
    }
    const { role } = this.serverContext;
    this.creationStatus = "checking";
    try {
      const order = await this.runWithToken(token =>
        this.api.verifyOrderCreation(token, this.businessId, role, key),
      );
      if (!order) {
        // A delayed original request may still arrive. Reuse its key even after a negative lookup.
        runInAction(() => { this.creationStatus = "retry"; });
        return { ok: false, error: "No encontramos el pedido. Revisa los datos y vuelve a registrarlo. Se conservará el mismo intento." };
      }
      runInAction(() => {
        this.replaceOrder(order);
        this.finishCreation();
      });
      void this.loadCreationReceipt(order);
      return { ok: true, order };
    } catch (error) {
      runInAction(() => { this.creationStatus = "unknown"; });
      return { ok: false, error: translateOperationError(error) };
    }
  }

  async createOrder(
    input: CreateOrderInput,
    operatorName: string,
  ): Promise<CreateOrderResult> {
    if (!this.permissions.canCreateOrder) return { ok: false, error: "Necesitas la etapa de Confirmación para crear pedidos." };
    if (input.paid && !this.actorCanCollectCash) return { ok: false, error: "Necesitas permiso de Caja para crear un pedido pagado." };
    const cleanAddress =
      input.modality === "delivery" && input.address?.street?.trim()
        ? {
            street: input.address.street.trim(),
            neighborhood: input.address.neighborhood?.trim() || undefined,
            reference: input.address.reference?.trim() || undefined,
            department: input.address.department?.trim() || undefined,
            city: input.address.city?.trim() || undefined,
            notes: input.address.notes?.trim() || undefined,
          }
        : undefined;

    const scheduledFor =
      input.scheduledFor && !Number.isNaN(new Date(input.scheduledFor).getTime())
        ? new Date(input.scheduledFor).toISOString()
        : null;

    if (this.serverContext) {
      const role = this.serverContext.role;
      const items = input.items.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        ...(item.productId ? { productId: item.productId } : {}),
        name: item.name.trim(),
        ...(item.variant?.trim() ? { variant: item.variant.trim() } : {}),
        quantity: Math.max(1, Math.round(item.quantity)),
        unitPrice: Math.max(0, roundMoney(item.unitPrice)),
        // Generated placeholders can exceed the API's optional image URL limit.
        ...(item.image?.trim() && item.image.trim().length <= 500 ? { image: item.image.trim() } : {}),
      }));
      const extraCharges = (input.extraCharges ?? [])
        .filter((charge) => charge.label.trim().length > 0 && charge.amount !== 0)
        .map((charge) => ({
          ...(charge.id ? { id: charge.id } : {}),
          label: charge.label.trim(),
          amount: roundMoney(charge.amount),
        }));

      if (this.creationStatus && this.creationStatus !== "retry") {
        return { ok: false, error: "Verifica el pedido anterior antes de registrar otro." };
      }
      const key = this.creationKey ?? makeIdempotencyKey("ord");
      this.creationKey = key;
      this.creationStatus = "sending";
      this.saving = true;
      try {
        sessionStorage.setItem(this.creationStorageKey, key);
        this.creationKeyPersisted = true;
      } catch {
        // Keep the key in memory for this workspace.
      }
      try {
        const created = await this.runWithToken((token) =>
          this.api.createOrder(
            token,
            this.businessId,
            role,
            {
              customerName: input.customerName.trim(),
              customerPhone: input.customerPhone.trim(),
              items,
              ...(extraCharges.length > 0 ? { extraCharges } : {}),
              shippingFee:
                input.modality === "delivery"
                  ? Math.max(0, roundMoney(input.shippingFee ?? 0))
                  : 0,
              modality: input.modality,
              table: input.modality === "onsite" ? input.table?.trim() || undefined : undefined,
              address: cleanAddress,
              carrier:
                input.modality === "delivery" ? input.carrier?.trim() || undefined : undefined,
              courierName:
                input.modality === "delivery" ? input.courierName?.trim() || undefined : undefined,
              trackingNumber:
                input.modality === "delivery"
                  ? input.trackingNumber?.trim() || undefined
                  : undefined,
              paymentMethod: input.paymentMethod,
              paid: Boolean(input.paid),
              paidWith:
                (input.paymentMethod === "cash" || input.paymentMethod === "cod") &&
                input.paidWith &&
                input.paidWith > 0
                  ? roundMoney(input.paidWith)
                  : undefined,
              channel: input.channel ?? "operator",
              conversationId: input.conversationId,
              scheduledFor,
              urgent: Boolean(input.urgent),
              notes: input.notes?.trim() || undefined,
              confirmOnCreate: Boolean(input.confirmOnCreate),
            },
            key,
          ),
        );

        runInAction(() => {
          this.replaceOrder(created);
          this.finishCreation();
          if (cleanAddress && created.customerPhone && input.saveAddressToCrm !== false) {
            this.upsertLocalAddressRecord({
              id: makeId("addr"),
              phone: created.customerPhone,
              customerName: created.customerName,
              address: cleanAddress,
              updatedAt: created.updatedAt,
            });
          }
        });
        void this.loadCreationReceipt(created);
        return { ok: true, order: created };
      } catch (error) {
        if (isUncertainMutationError(error) || (error instanceof PedidosOperationApiError &&
            (error.status === 408 || error.code === "idempotency-key-reused"))) {
          runInAction(() => { this.creationStatus = "unknown"; });
          return { ok: false, error: "El pedido pudo haberse registrado. Verifica su estado antes de continuar." };
        }
        this.finishCreation();
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    // Local fallback for tests without serverContext
    const nowIso = new Date().toISOString();
    const code = this.nextOrderCode();
    const id = makeId("ord");
    const actor = operatorName.trim() || "Operador";

    const items: OrderItem[] = input.items.map((item) => ({
      ...item,
      id: item.id ?? makeId("item"),
      name: item.name.trim(),
      quantity: Math.max(1, Math.round(item.quantity)),
      unitPrice: Math.max(0, roundMoney(item.unitPrice)),
    }));

    const extraCharges: OrderExtraCharge[] = (input.extraCharges ?? [])
      .filter((charge) => charge.label.trim().length > 0 && charge.amount !== 0)
      .map((charge) => ({
        id: charge.id ?? makeId("extra"),
        label: charge.label.trim(),
        amount: roundMoney(charge.amount),
      }));

    const shippingFee =
      input.modality === "delivery"
        ? Math.max(0, roundMoney(input.shippingFee ?? 0))
        : 0;
    const { subtotal, merchandiseTotal } = merchandiseTotals(items, extraCharges);
    const total = orderTotal(merchandiseTotal, shippingFee);

    const initialStage: OrderStage = scheduledFor
      ? "new"
      : input.confirmOnCreate
        ? "confirmed"
        : "new";

    const channel = input.channel ?? "operator";
    const statusHistory = [
      {
        id: makeId("ev"),
        stage: "new" as OrderStage,
        label: this.stageLabel("new"),
        at: nowIso,
        operator: actor,
        ...(scheduledFor ? { note: `Programado para ${scheduledFor}` } : {}),
      },
    ];

    if (initialStage === "confirmed") {
      statusHistory.push({
        id: makeId("ev"),
        stage: "confirmed",
        label: this.stageLabel("confirmed"),
        at: nowIso,
        operator: actor,
      });
    }

    const firstName = input.customerName.trim().split(/\s+/)[0] || "cliente";
    const automations = [
      {
        id: makeId("wa"),
        channel: "whatsapp" as const,
        event: scheduledFor ? "Pedido programado" : "Pedido recibido",
        message: scheduledFor
          ? `Hola ${firstName}, programamos tu pedido ${code} por ${formatCOP(total)}.`
          : `Hola ${firstName}, recibimos tu pedido ${code} por ${formatCOP(total)}.`,
        sentAt: nowIso,
        status: "sent" as const,
      },
    ];

    const operatorTrail = [
      {
        id: makeId("aud"),
        operator: actor,
        action: scheduledFor
          ? `Pedido ${code} programado (${formatCOP(total)})`
          : `Pedido ${code} creado (${formatCOP(total)})`,
        at: nowIso,
      },
    ];

    const order: Order = {
      id,
      code,
      version: 1,
      currency: "COP",
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      items,
      extraCharges,
      shippingFee,
      subtotal,
      total,
      modality: input.modality,
      table: input.modality === "onsite" ? input.table?.trim() || undefined : undefined,
      address: cleanAddress,
      carrier: input.modality === "delivery" ? input.carrier?.trim() || undefined : undefined,
      courierName:
        input.modality === "delivery" ? input.courierName?.trim() || undefined : undefined,
      trackingNumber:
        input.modality === "delivery" ? input.trackingNumber?.trim() || undefined : undefined,
      paymentMethod: input.paymentMethod,
      paid: Boolean(input.paid),
      paidWith:
        (input.paymentMethod === "cash" || input.paymentMethod === "cod") &&
        input.paidWith &&
        input.paidWith > 0
          ? roundMoney(input.paidWith)
          : undefined,
      channel,
      stage: initialStage,
      scheduledFor,
      notes: input.notes?.trim() || undefined,
      deliveryAttempts: [],
      urgent: Boolean(input.urgent),
      createdAt: nowIso,
      updatedAt: nowIso,
      statusHistory,
      automations,
      operatorTrail,
    };

    runInAction(() => {
      this.orders.unshift(order);
      this.persistOrders();
    });

    if (cleanAddress && order.customerPhone && input.saveAddressToCrm !== false) {
      await this.saveCustomerAddress(order.customerPhone, order.customerName, cleanAddress);
    }

    return { ok: true, order };
  }

  async moveOrder(
    orderId: string,
    toStage: OrderStage,
    operatorName: string,
    allowedStages?: OrderOperatorStage[],
    receiptReference?: string,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    if (toStage === "delivered") {
      return { ok: false, error: "Usa Confirmar entrega para generar el comprobante." };
    }

    if (allowedStages && !canOperatorMoveTo(toStage, allowedStages)) {
      return {
        ok: false,
        error: "No tienes permiso para mover pedidos a esta etapa.",
      };
    }

    if (order.stage === toStage) return { ok: true, order };
    if (order.scheduledFor) return { ok: false, error: "Activa el pedido programado antes de cambiar de etapa." };
    if (toStage === "preparing" && this.requirePrepaymentBeforePrep && !order.paid) {
      return { ok: false, error: "Este negocio exige pago confirmado antes de iniciar la preparación." };
    }
    const reference = toStage === "confirmed" && order.workflow?.receiptRequired ? receiptReference?.trim() : undefined;
    if (toStage === "confirmed" && order.workflow?.receiptRequired && !reference) {
      return { ok: false, error: "Verifica el comprobante de transferencia e ingresa su referencia." };
    }

    if (this.serverContext) {
      if (!isBackendStage(toStage)) {
        return {
          ok: false,
          error: "Solo las etapas estándar del flujo se sincronizan con el servidor.",
        };
      }
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.transitionOrder(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            toStage,
            ...(reference ? { note: reference } : {}),
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    this.applyLocalStage(order, toStage, actor, nowIso, reference);
    this.persistOrders();
    return { ok: true, order };
  }

  private applyLocalStage(order: Order, toStage: OrderStage, actor: string, nowIso: string, note?: string): void {
    const label = this.stageLabel(toStage);

    order.stage = toStage;
    order.scheduledFor = null;
    order.version += 1;
    order.updatedAt = nowIso;
    if (toStage === "delivered") {
      order.deliveredAt = nowIso;
    }

    order.statusHistory.push({
      id: makeId("ev"),
      stage: toStage,
      ...(note ? { note } : {}),
      label,
      at: nowIso,
      operator: actor,
    });

    order.operatorTrail.push({
      id: makeId("aud"),
      operator: actor,
      action: `Movido a ${label}`,
      at: nowIso,
    });

    const autoMsg = this.buildAutomationForStage(order, toStage);
    if (autoMsg) {
      order.automations.push({
        id: makeId("wa"),
        channel: "whatsapp",
        event: label,
        message: autoMsg,
        sentAt: nowIso,
        status: "sent",
      });
    }
  }

  async advanceOrder(
    orderId: string,
    operatorName: string,
    allowedStages?: OrderOperatorStage[],
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    const next = nextOrderStage(order, this.columns);
    if (!next) {
      return { ok: false, error: "Este pedido ya está en un estado final." };
    }

    return this.moveOrder(orderId, next, operatorName, allowedStages);
  }

  private async reconcilePendingPayment(
    orderId: string,
    pending: PendingPaymentVerification,
  ): Promise<
    | { status: "confirmed"; order: Order }
    | { status: "unchanged"; order?: Order }
    | { status: "unreachable" }
  > {
    if (!this.serverContext) return { status: "unreachable" };
    const role = this.serverContext.role;
    try {
      const previousBoardVersion = this.boardLayoutVersion;
      const workspace = await this.runWithToken((token) =>
        this.api.getWorkspace(token, this.businessId, role),
      );
      runInAction(() => {
        this.applyWorkspaceState(workspace, previousBoardVersion);
      });
      const refreshed = workspace.orders.find((candidate) => candidate.id === orderId);
      if (refreshed && refreshed.paid === pending.targetPaid &&
          (pending.options?.action !== "refund" || refreshed.cancellation?.refundStatus === "refunded")) {
        return { status: "confirmed", order: refreshed };
      }
      return { status: "unchanged", order: refreshed };
    } catch {
      return { status: "unreachable" };
    }
  }

  async recordPayment(
    orderId: string,
    operatorName: string,
    options?: PaymentOptions,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    const action = options?.action ?? "charge";
    const nextPaid = action === "charge";
    if (options?.expectedVersion !== undefined && options.expectedVersion !== order.version) {
      return { ok: false, error: "El pedido cambió. Cierra y revisa sus movimientos antes de continuar." };
    }
    if (action === "refund" ? order.cancellation?.refundStatus !== "pending" || !order.paid
      : order.stage === "cancelled" || order.stage === "delivered" || order.paid === nextPaid) {
      return { ok: false, error: "Este movimiento ya no corresponde al estado del pedido." };
    }
    if (!nextPaid && !options?.note?.trim()) {
      return { ok: false, error: "Escribe el motivo del movimiento." };
    }
    if (this.serverContext) {
      if (this.inFlightPaymentOrderIds.has(orderId)) {
        return { ok: false, uncertain: true, error: UNCERTAIN_PAYMENT_MESSAGE };
      }
      const role = this.serverContext.role;
      const existingPending = this.pendingPaymentVerifications.get(orderId);
      const isRetry = Boolean(
        existingPending && existingPending.expectedVersion === order.version,
      );
      if (isRetry && (existingPending!.options?.action ?? "charge") !== action) {
        return { ok: false, uncertain: true, error: UNCERTAIN_PAYMENT_MESSAGE };
      }
      const effectiveOptions = isRetry ? existingPending!.options : options;
      const idempotencyKey = isRetry
        ? existingPending!.idempotencyKey
        : makeIdempotencyKey("pay");
      const pendingRecord: PendingPaymentVerification = {
        orderId,
        idempotencyKey,
        expectedVersion: order.version,
        targetPaid: nextPaid,
        options: effectiveOptions,
      };
      this.inFlightPaymentOrderIds.add(orderId);
      runInAction(() => {
        this.saving = true;
      });
      try {
        const result = await this.runWithToken((token) =>
          this.api.recordPayment(
            token,
            this.businessId,
            role,
            orderId,
            {
              expectedVersion: order.version,
              paid: nextPaid,
              ...(action === "refund" ? { refund: true } : {}),
              ...(effectiveOptions?.paymentMethod
                ? { paymentMethod: effectiveOptions.paymentMethod }
                : {}),
              ...(effectiveOptions?.receivedAmount !== undefined
                ? { receivedAmount: roundMoney(effectiveOptions.receivedAmount) }
                : {}),
              ...(effectiveOptions?.cashCustodian
                ? { cashCustodian: effectiveOptions.cashCustodian }
                : {}),
              ...(effectiveOptions?.note ? { note: effectiveOptions.note } : {}),
            },
            idempotencyKey,
          ),
        );
        runInAction(() => {
          this.pendingPaymentVerifications.delete(orderId);
          this.replaceOrder(result.order);
          this.prependJournalEntry(result.journalEntry);
          if (this.loading) void this.loadFromServer();
        });
        return { ok: true, order: result.order, journalEntry: result.journalEntry };
      } catch (error) {
        if (isUncertainMutationError(error)) {
          runInAction(() => {
            this.pendingPaymentVerifications.set(orderId, pendingRecord);
          });
          const reconciled = await this.reconcilePendingPayment(orderId, pendingRecord);
          if (reconciled.status === "confirmed") {
            return { ok: true, order: reconciled.order };
          }
          if (!nextPaid) {
            return {
              ok: false, uncertain: true,
              error: "No se confirmó la salida de Caja. Actualiza los movimientos antes de continuar. No vuelvas a entregar dinero.",
            };
          }
          if (reconciled.status === "unchanged") {
            return {
              ok: false,
              error: "No pudimos registrar el cobro en el servidor. El pedido sigue pendiente.",
            };
          }
          return {
            ok: false,
            uncertain: true,
            error: UNCERTAIN_PAYMENT_MESSAGE,
          };
        }
        runInAction(() => {
          this.pendingPaymentVerifications.delete(orderId);
        });
        return this.handleServerMutationError(error);
      } finally {
        this.inFlightPaymentOrderIds.delete(orderId);
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    runInAction(() => {
      order.paid = nextPaid;
      if (action === "refund" && order.cancellation) order.cancellation.refundStatus = "refunded";
      order.version += 1;
      order.updatedAt = nowIso;
      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: nextPaid ? "Pago registrado" : action === "refund" ? "Reembolso registrado" : "Cobro revertido",
        at: nowIso,
      });
      this.persistOrders();
    });
    return { ok: true, order };
  }

  async updateCarrierAndTracking(
    orderId: string,
    carrier: string,
    trackingNumber: string,
    operatorName: string,
    courierName?: string,
  ): Promise<OrderMutationResult> {
    if (!this.permissions.canEditLogistics) return { ok: false, error: "Necesitas la etapa de Despacho para editar la logística." };
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    const cleanCarrier = carrier.trim();
    const cleanTracking = trackingNumber.trim();
    const cleanCourier = courierName !== undefined ? courierName.trim() : undefined;
    const clearCourierForThirdParty =
      courierName === undefined &&
      cleanCarrier.length > 0 &&
      cleanCarrier.toLowerCase() !== "envío propio" &&
      cleanCarrier.toLowerCase() !== "envio propio";

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.updateLogistics(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            carrier: cleanCarrier || null,
            trackingNumber: cleanTracking || null,
            ...(courierName !== undefined
              ? { courierName: cleanCourier || null }
              : clearCourierForThirdParty
                ? { courierName: null }
                : {}),
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    runInAction(() => {
      order.carrier = cleanCarrier || undefined;
      order.trackingNumber = cleanTracking || undefined;
      if (courierName !== undefined) {
        order.courierName = cleanCourier || undefined;
      } else if (clearCourierForThirdParty) {
        order.courierName = undefined;
      }
      order.version += 1;
      order.updatedAt = nowIso;

      const details = [
        `Transportadora actualizada: ${cleanCarrier || "Sin definir"}`,
        order.courierName ? `Domiciliario ${order.courierName}` : null,
        cleanTracking ? `Guía ${cleanTracking}` : null,
      ]
        .filter(Boolean)
        .join(" · ");

      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: details,
        at: nowIso,
      });
      this.persistOrders();
    });
    return { ok: true, order };
  }

  async unassignCarrier(
    orderId: string,
    operatorName: string,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.updateLogistics(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            carrier: null,
            courierName: null,
            trackingNumber: null,
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    const previous = order.carrier;

    runInAction(() => {
      order.carrier = undefined;
      order.courierName = undefined;
      order.trackingNumber = undefined;
      order.version += 1;
      order.updatedAt = nowIso;
      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: previous
          ? `Desasignada transportadora ${previous} y guía`
          : "Transportadora y guía desasignadas",
        at: nowIso,
      });
      this.persistOrders();
    });
    return { ok: true, order };
  }

  async scheduleOrder(
    orderId: string,
    scheduledForIso: string,
    operatorName: string,
  ): Promise<OrderMutationResult> {
    if (!this.permissions.canSchedule) return { ok: false, error: "Necesitas la etapa de Confirmación para programar pedidos." };
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }
    const parsed = new Date(scheduledForIso);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, error: "La fecha programada no es válida." };
    }

    const iso = parsed.toISOString();

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.scheduleOrder(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            scheduledFor: iso,
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";

    runInAction(() => {
      order.scheduledFor = iso;
      order.stage = "new";
      order.version += 1;
      order.updatedAt = nowIso;
      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: `Reprogramado para ${parsed.toLocaleString("es-CO")}`,
        at: nowIso,
      });
      this.persistOrders();
    });
    return { ok: true, order };
  }

  async activateScheduledOrder(
    orderId: string,
    operatorName: string,
  ): Promise<OrderMutationResult> {
    if (!this.permissions.canSchedule) return { ok: false, error: "Necesitas la etapa de Confirmación para activar pedidos." };
    const order = this.byId(orderId);
    if (!order || !order.scheduledFor) {
      return { ok: false, error: "El pedido no está programado." };
    }

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.scheduleOrder(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            scheduledFor: null,
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";

    runInAction(() => {
      order.scheduledFor = null;
      order.stage = "new";
      order.version += 1;
      order.updatedAt = nowIso;
      order.statusHistory.push({
        id: makeId("ev"),
        stage: "new",
        label: this.stageLabel("new"),
        at: nowIso,
        operator: actor,
        note: "Activado desde pedidos programados",
      });
      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: "Pedido programado activado manualmente en el tablero",
        at: nowIso,
      });
      this.persistOrders();
    });
    return { ok: true, order };
  }

  async cancelOrder(
    orderId: string,
    reasonOrPayload: string | CancelOrderInputPayload,
    operatorName: string,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }
    const cancelReason = this.cancellationBlockReason(order, this.serverContext?.role !== "operator");
    if (cancelReason) return { ok: false, error: cancelReason };

    const payload: CancelOrderInputPayload =
      typeof reasonOrPayload === "string"
        ? {
            cause: reasonOrPayload.trim() ? "other" : "customer_request",
            reason: reasonOrPayload.trim() || undefined,
          }
        : {
            cause: reasonOrPayload.cause,
            reason: reasonOrPayload.reason?.trim() || undefined,
          };

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.cancelOrder(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            cause: payload.cause,
            ...(payload.reason ? { reason: payload.reason } : {}),
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    const cleanReason =
      payload.reason || CANCELLATION_CAUSE_LABELS[payload.cause] || "Cancelado por operador";

    runInAction(() => {
      order.stage = "cancelled";
      order.scheduledFor = null;
      order.cancellationReason = cleanReason;
      order.cancellation = {
        cause: payload.cause,
        reason: cleanReason,
        cancelledBy: actor,
        cancelledAt: nowIso,
        refundStatus: order.paid ? "pending" : "none",
      };
      order.version += 1;
      order.updatedAt = nowIso;

      order.statusHistory.push({
        id: makeId("ev"),
        stage: "cancelled",
        label: STAGE_LABELS.cancelled,
        at: nowIso,
        operator: actor,
        note: cleanReason,
      });

      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: `Pedido cancelado: ${cleanReason}`,
        at: nowIso,
      });

      const autoMsg = this.buildAutomationForStage(order, "cancelled");
      if (autoMsg) {
        order.automations.push({
          id: makeId("wa"),
          channel: "whatsapp",
          event: "Pedido cancelado",
          message: autoMsg,
          sentAt: nowIso,
          status: "sent",
        });
      }

      this.persistOrders();
    });
    return { ok: true, order };
  }

  async bulkCancelOrders(
    orderIds: string[],
    reasonOrPayload: string | CancelOrderInputPayload,
    operatorName: string,
  ): Promise<BulkCancelResult> {
    const uniqueIds = Array.from(new Set(orderIds));
    const cancelledIds: string[] = [];
    const errors: string[] = [];

    for (const id of uniqueIds) {
      const res = await this.cancelOrder(id, reasonOrPayload, operatorName);
      if (res.ok) {
        cancelledIds.push(id);
      } else if (res.error) {
        errors.push(res.error);
      }
    }

    return {
      ok: errors.length === 0,
      cancelledIds,
      errors,
    };
  }

  async verifyDelivery(orderId: string): Promise<OrderMutationResult> {
    if (!this.serverContext) return { ok: false };
    const { role } = this.serverContext;
    try {
      const { order, journal } = await this.runWithToken(token =>
        this.api.getOrder(token, this.businessId, role, orderId),
      );
      runInAction(() => {
        this.replaceOrder(order);
        for (const entry of journal) this.prependJournalEntry(entry);
        if (this.loading) void this.loadFromServer();
      });
      if (order.stage === "delivered" && order.paid && order.paymentClosing) {
        return { ok: true, order };
      }
      return { ok: false, error: "La entrega aún no figura cerrada. Revisa el pedido antes de confirmar. No repitas el cobro." };
    } catch {
      return { ok: false, uncertain: true, error: "No pudimos comprobar la entrega. Verifica el estado antes de continuar. No repitas el cobro." };
    }
  }

  async deliverOrder(
    orderId: string,
    operatorName: string,
    options?: DeliverOrderOptions,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) return { ok: false, error: "El pedido ya no existe." };
    if (options?.expectedVersion !== undefined && options.expectedVersion !== order.version) {
      return { ok: false, error: "El pedido cambió. Cierra esta ventana y revisa el pago antes de continuar." };
    }
    if (order.stage !== (order.modality === "delivery" ? "in_transit" : "ready")) {
      return { ok: false, error: "La etapa actual del pedido no admite el cierre de entrega." };
    }
    if (!this.permissions.canDispatch) {
      return { ok: false, error: "Necesitas permiso de Despacho para confirmar la entrega." };
    }
    if (!order.paid && !this.permissions.canCollectCash) {
      return { ok: false, error: "Necesitas permiso de Caja para cobrar al entregar." };
    }
    if (this.inFlightPaymentOrderIds.has(orderId) || this.isVerifyingPayment(orderId)) {
      return { ok: false, error: "Espera a que se confirme el movimiento de Caja antes de entregar." };
    }

    const expectedAmount = order.paid ? 0 : roundMoney(order.total);
    const receivedAmount = roundMoney(options?.receivedAmount ?? 0);
    const changeAmount = moneyDifference(receivedAmount, expectedAmount);
    if (order.paid && receivedAmount !== 0) {
      return { ok: false, error: "Este pedido ya está pagado. No registres otro cobro." };
    }
    if (!Number.isFinite(changeAmount) || changeAmount < 0 || (!order.paid && options?.receivedAmount === undefined)) {
      return { ok: false, error: "El monto recibido debe cubrir el total del pedido." };
    }
    const recipientName = options?.recipientName?.trim() || order.customerName;
    if (this.serverContext) {
      const { role } = this.serverContext;
      const key = makeIdempotencyKey("del");
      const payload = {
        expectedVersion: order.version,
        ...(!order.paid ? { receivedAmount } : {}),
        recipientName,
        ...(options?.cashCustodian?.trim() ? { cashCustodian: options.cashCustodian.trim() } : {}),
        ...(options?.note?.trim() ? { note: options.note.trim() } : {}),
      };
      this.inFlightPaymentOrderIds.add(orderId);
      this.saving = true;
      try {
        const result = await this.runWithToken(token =>
          this.api.closeDelivery(token, this.businessId, role, orderId, payload, key),
        );
        runInAction(() => {
          this.replaceOrder(result.order);
          this.prependJournalEntry(result.journalEntry);
          if (this.loading) void this.loadFromServer();
        });
        return { ok: true, order: result.order, journalEntry: result.journalEntry };
      } catch (error) {
        if (isUncertainMutationError(error) || (error instanceof PedidosOperationApiError && error.status === 408)) {
          return await this.verifyDelivery(orderId);
        }
        return this.handleServerMutationError(error);
      } finally {
        this.inFlightPaymentOrderIds.delete(orderId);
        runInAction(() => { this.saving = false; });
      }
    }

    const nowIso = new Date().toISOString();
    const actor = operatorName.trim() || "Operador";
    this.applyLocalStage(order, "delivered", actor, nowIso);
    order.paid = true;
    order.paymentClosing = {
      receiptReference: `COB-${String(this.paymentJournal.length + 1).padStart(4, "0")}`,
      expectedAmount,
      receivedAmount,
      changeAmount,
      balance: 0,
      currency: order.currency ?? "COP",
      recipientName,
      closedBy: actor,
      cashCustodian: options?.cashCustodian?.trim() || order.courierName || actor,
      closedAt: nowIso,
    };
    this.persistOrders();
    return { ok: true, order };
  }

  async recordDeliveryFailure(
    orderId: string,
    input: DeliveryFailureInputPayload,
    operatorName: string,
  ): Promise<OrderMutationResult> {
    const order = this.byId(orderId);
    if (!order) {
      return { ok: false, error: "El pedido ya no existe." };
    }

    if (this.serverContext) {
      const role = this.serverContext.role;
      runInAction(() => {
        this.saving = true;
      });
      try {
        const updated = await this.runWithToken((token) =>
          this.api.recordDeliveryFailure(token, this.businessId, role, orderId, {
            expectedVersion: order.version,
            motive: input.motive,
            ...(input.detail?.trim() ? { detail: input.detail.trim() } : {}),
            outcome: input.outcome,
            ...(input.returnStatus ? { returnStatus: input.returnStatus } : {}),
            ...(input.unitsSent !== undefined ? { unitsSent: input.unitsSent } : {}),
            ...(input.unitsRecovered !== undefined
              ? { unitsRecovered: input.unitsRecovered }
              : {}),
            ...(input.unitsMissing !== undefined
              ? { unitsMissing: input.unitsMissing }
              : {}),
            ...(input.evidence?.trim() ? { evidence: input.evidence.trim() } : {}),
          }),
        );
        runInAction(() => {
          this.replaceOrder(updated);
        });
        return { ok: true, order: updated };
      } catch (error) {
        return this.handleServerMutationError(error);
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const actor = operatorName.trim() || "Operador";
    const motiveLabel = input.motiveLabel?.trim() || input.motive;
    const detail = input.detail?.trim() ?? "";
    const noteLine = formatDeliveryIncidentNote(motiveLabel, detail, input.outcome, now);
    const existingNotes = (order.notes ?? "").trim();

    const attempt: OrderDeliveryAttempt = {
      id: makeId("att"),
      attemptNumber: order.deliveryAttempts.length + 1,
      motive: input.motive,
      motiveLabel,
      ...(detail ? { detail } : {}),
      outcome: input.outcome,
      returnStatus: input.returnStatus ?? "pending_return",
      actor,
      at: nowIso,
    };

    runInAction(() => {
      order.notes = existingNotes ? `${existingNotes}\n${noteLine}` : noteLine;
      order.scheduledFor = null;
      order.version += 1;
      order.updatedAt = nowIso;
      order.deliveryAttempts.push(attempt);

      if (input.outcome === "cancel") {
        const reason = detail ? `${motiveLabel}: ${detail}` : motiveLabel;
        order.stage = "cancelled";
        order.cancellationReason = reason;
        order.cancellation = {
          cause: "undeliverable",
          reason,
          cancelledBy: actor,
          cancelledAt: nowIso,
          refundStatus: order.paid ? "pending" : "none",
        };
      } else {
        order.stage = "ready";
        order.urgent = true;
      }

      const label = this.stageLabel(order.stage);
      order.statusHistory.push({
        id: makeId("ev"),
        stage: order.stage,
        label,
        at: nowIso,
        operator: actor,
        note: noteLine,
      });

      order.operatorTrail.push({
        id: makeId("aud"),
        operator: actor,
        action: `Novedad de entrega registrada (${motiveLabel})`,
        at: nowIso,
      });

      this.persistOrders();
    });

    return { ok: true, order };
  }

  // -------------------------------------------------------------------------
  // Board column management (local UI preferences)
  // -------------------------------------------------------------------------

  private async saveColumns(columns: OrderColumn[]): Promise<ColumnResult> {
    if (!this.serverContext) {
      this.columns = columns;
      return { ok: true };
    }
    const { role } = this.serverContext;
    if (role !== "admin") return { ok: false, error: "Solo el administrador puede modificar las columnas." };
    if (this.savingBoardLayout || this.loading) return { ok: false, error: "El tablero se está actualizando." };
    const expectedVersion = this.boardLayoutVersion;
    this.savingBoardLayout = true;
    try {
      const layout = await this.runWithToken(token =>
        this.api.saveBoardLayout(token, this.businessId, role, { expectedVersion, columns }),
      );
      runInAction(() => {
        if (layout.version < this.boardLayoutVersion) return;
        this.columns = layout.columns;
        this.boardLayoutVersion = layout.version;
      });
      return { ok: true };
    } catch (error) {
      if (error instanceof AccessError && error.status === 409) {
        await this.loadFromServer();
        return {
          ok: false,
          conflict: true,
          error: this.error || this.loading
            ? "El tablero cambió. Recarga la página y revisa las columnas antes de reintentar."
            : "El tablero cambió en otra sesión. Revisa las columnas actualizadas antes de reintentar.",
        };
      }
      if (error instanceof AccessError && error.status === 403) {
        return { ok: false, error: "No tienes permiso para cambiar las columnas del tablero." };
      }
      return { ok: false, error: translateOperationError(error) };
    } finally {
      runInAction(() => { this.savingBoardLayout = false; });
    }
  }

  private validateColumn(label: string, color: string, id?: string): string | null {
    const key = columnKey(label);
    if (!key || [...label].length > 40) return "El nombre debe tener entre 1 y 40 caracteres.";
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return "Selecciona un color válido.";
    if (this.columns.some(column => column.id !== id && columnKey(column.label) === key)) {
      return "Ya existe una columna con ese nombre.";
    }
    return null;
  }

  async addColumn(label: string, color?: string): Promise<ColumnResult> {
    if (this.columns.length >= 15) return { ok: false, error: "El tablero admite hasta 15 columnas." };
    const clean = label.trim();
    const chosenColor = color?.trim() ?? CUSTOM_COLUMN_COLORS[this.columns.length % CUSTOM_COLUMN_COLORS.length];
    const error = this.validateColumn(clean, chosenColor);
    if (error) return { ok: false, error };
    return this.saveColumns([...this.columns, {
      id: makeId("col").replace("col-", "col_"),
      label: clean,
      color: chosenColor,
      isDefault: false,
    }]);
  }

  async renameColumn(columnId: string, label: string, color?: string): Promise<ColumnResult> {
    const column = this.columns.find(col => col.id === columnId);
    if (!column) return { ok: false, error: "La columna ya no existe." };
    const clean = label.trim();
    const chosenColor = color?.trim() ?? column.color;
    const error = this.validateColumn(clean, chosenColor, columnId);
    if (error) return { ok: false, error };
    return this.saveColumns(this.columns.map(col =>
      col.id === columnId ? { ...col, label: clean, color: chosenColor } : col,
    ));
  }

  async moveColumn(columnId: string, direction: "left" | "right"): Promise<ColumnResult> {
    const index = this.columns.findIndex(col => col.id === columnId);
    const target = direction === "left" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= this.columns.length) {
      return { ok: false, error: "No se puede mover la columna en esa dirección." };
    }
    const updated = [...this.columns];
    const [moved] = updated.splice(index, 1);
    updated.splice(target, 0, moved);
    return this.saveColumns(updated);
  }

  async deleteColumn(columnId: string): Promise<ColumnResult> {
    const column = this.columns.find(col => col.id === columnId);
    if (!column) return { ok: false, error: "La columna ya no existe." };
    if (column.isDefault) {
      return { ok: false, error: "Las columnas predeterminadas del flujo no se pueden eliminar." };
    }

    const remaining = this.columns.filter(col => col.id !== columnId);
    if (this.serverContext) return this.saveColumns(remaining);

    const nowIso = new Date().toISOString();
    let movedAny = false;
    for (const order of this.orders) {
      if (order.stage === columnId) {
        order.stage = "new";
        order.updatedAt = nowIso;
        order.operatorTrail.push({
          id: makeId("aud"),
          operator: "Sistema",
          action: `Movido a Nuevo al eliminar la columna «${column.label}»`,
          at: nowIso,
        });
        movedAny = true;
      }
    }

    this.columns = remaining;
    if (movedAny) {
      this.persistOrders();
    }
    return { ok: true };
  }

  // -------------------------------------------------------------------------
  // CRM saved customer addresses & carrier preferences
  // -------------------------------------------------------------------------

  async saveCustomerAddress(
    phone: string,
    customerName: string,
    address: OrderAddress,
  ): Promise<SavedCustomerAddress | null> {
    if (!this.permissions.canSaveAddress) return null;
    const normalized = normalizePhone(phone);
    const street = address.street.trim();
    if (!normalized || !street) return null;

    const cleanAddress: OrderAddress = { ...address, street };

    if (this.serverContext) {
      const role = this.serverContext.role;
      try {
        const saved = await this.runWithToken((token) =>
          this.api.upsertAddress(token, this.businessId, role, {
            phone: phone.trim(),
            customerName: customerName.trim(),
            address: cleanAddress,
          }),
        );
        runInAction(() => {
          this.upsertLocalAddressRecord(saved);
        });
        return saved;
      } catch {
        return null;
      }
    }

    const nowIso = new Date().toISOString();
    const existing = this.savedAddresses.find(
      (entry) =>
        normalizePhone(entry.phone) === normalized &&
        entry.address.street.trim().toLowerCase() === street.toLowerCase(),
    );

    const record: SavedCustomerAddress = {
      id: existing ? existing.id : makeId("addr"),
      phone: phone.trim(),
      customerName: customerName.trim(),
      address: cleanAddress,
      updatedAt: nowIso,
    };

    runInAction(() => {
      this.upsertLocalAddressRecord(record);
      this.persistAddresses();
    });
    return record;
  }

  getCustomerAddresses(phone: string): SavedCustomerAddress[] {
    const normalized = normalizePhone(phone);
    if (!normalized) return [];
    return this.savedAddresses.filter((entry) => {
      const entryDigits = normalizePhone(entry.phone);
      return (
        entryDigits === normalized ||
        (normalized.length >= 7 && entryDigits.endsWith(normalized.slice(-10)))
      );
    });
  }
}
