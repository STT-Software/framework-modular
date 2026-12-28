import type { AssistanceSettings } from "../domain/assistance";
import { makeAutoObservable, runInAction } from "mobx";
import { AccessError } from "@/modules/business-access/public";
import {
  conversationsApi, type ConversationAction, type ConversationSession, type ConversationsApi, type InboundMessage,
} from "../../api/pedidosOperationApi";
import {
  PIPELINE_STAGES, DEFAULT_CHANNEL_CONFIG, LOCAL_CHANNEL, isConversationChannel, deriveCrmStage, derivePipelineStage, matchesDateFilter, phonesMatch,
  type ChannelConfigState, type Conversation, type ConversationChannel, type CrmStageId,
  type DateFilter, type InboxFilter, type OrderNotificationEventType, type PipelineOverrideEntry,
  type PipelineStageId, type TimelineItem,
} from "../domain/conversationsDomain";
import type { PipelineAppointment, PipelineLayout, StageStyle } from "../domain/pipeline";
import type { OpportunityCommand, Owner } from "../domain/opportunity";
import type { Order } from "../domain/order";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function purgeLegacySecret(businessId: string) {
  if (typeof window === "undefined") return;
  try {
    const key = `necto.pedidos.conversations.channelConfig.${businessId}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const cleaned = JSON.parse(raw, (field, value) => field === "apiKey" ? undefined : value);
    if (raw.includes("apiKey")) window.localStorage.setItem(key, JSON.stringify(cleaned));
  } catch {
    // Legacy settings never hydrate the store, even when browser storage is unavailable.
  }
}

function describeFailure(error: unknown): string {
  if (error instanceof AccessError) {
    if (error.status === 401) return "Tu sesión expiró. Vuelve a iniciar sesión.";
    if (error.status === 403) return "Tu perfil ya no tiene permiso para esta acción.";
    if (error.status === 404) return "El chat o pedido ya no está disponible. Actualiza la bandeja.";
    if (error.status === 409) return "La conversación cambió en otra sesión. Actualiza la bandeja e inténtalo de nuevo.";
    if (error.status === 400) return "Revisa los datos enviados. El mensaje admite hasta 4096 caracteres.";
    return "No se pudo completar la solicitud de Conversaciones. Inténtalo de nuevo.";
  }
  return error instanceof Error ? error.message : "No se pudo actualizar la conversación.";
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}
export class ConversationsStore {
  conversations: Conversation[] = [];
  appointments: PipelineAppointment[] | null | undefined = undefined;
  appointmentError = "";
  private agendaVersion = 0;
  layout: PipelineLayout | null = null;
  assistance: AssistanceSettings = { version: 0, enabled: false };
  owners: Owner[] = [];
  timezone = "America/Bogota";
  selectedId: string | null = null;
  channelConfig: ChannelConfigState = structuredClone(DEFAULT_CHANNEL_CONFIG);
  inboxFilter: InboxFilter = "all";
  dateFilter: DateFilter = "all";
  searchQuery = "";
  loading = false;
  loaded = false;
  sending = false;
  error: string | null = null;
  private pending = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly api: ConversationsApi;

  constructor(businessId: string, serverContext: ConversationSession, api = conversationsApi(businessId, serverContext)) {
    this.api = api;
    makeAutoObservable<ConversationsStore, "api" | "queue">(this, { api: false, queue: false });
    purgeLegacySecret(businessId);
  }

  get saving() { return this.pending > 0; }

  // Serialize refreshes with writes, including rapid stage changes and automatic read receipts.
  private enqueue<T>(request: () => Promise<T>, apply: (value: T) => void, loading = false): Promise<Result<T>> {
    if (loading) this.loading = true;
    else this.pending++;
    const task = this.queue.then(async (): Promise<Result<T>> => {
      try {
        const value = await request();
        runInAction(() => {
          apply(value);
          this.error = null;
        });
        return { ok: true, value };
      } catch (error) {
        const message = describeFailure(error);
        runInAction(() => {
          this.error = message;
          if (error instanceof AccessError && (error.status === 401 || error.status === 403)) {
            this.loaded = false;
            this.selectedId = null;
            this.conversations = [];
            this.owners = [];
            this.assistance = { version: 0, enabled: false };
            this.layout = null;
            this.clearAppointments();
            this.channelConfig = structuredClone(DEFAULT_CHANNEL_CONFIG);
          }
        });
        return { ok: false, error: message };
      } finally {
        runInAction(() => {
          if (loading) this.loading = false;
          else this.pending--;
        });
      }
    });
    this.queue = task;
    return task;
  }

  clearAppointments() {
    this.agendaVersion++;
    this.appointments = undefined;
    this.appointmentError = "";
  }

  async loadAppointments() {
    const version = ++this.agendaVersion;
    try {
      const data = await this.api.appointments();
      runInAction(() => {
        if (this.agendaVersion !== version) return;
        this.appointments = data.appointments;
        this.appointmentError = "";
      });
    } catch {
      runInAction(() => {
        if (this.agendaVersion !== version) return;
        this.appointments = undefined;
        this.appointmentError = "No se pudo consultar Agenda.";
      });
    }
  }

  async setAppointment(item: PipelineAppointment) {
    const version = ++this.agendaVersion;
    const result = await this.enqueue(
      () => this.api.setAppointment(item.opportunityId, item.id, !item.linked),
      data => {
        if (this.agendaVersion !== version) return;
        this.appointments = data.appointments;
        this.appointmentError = "";
      },
    );
    if (!result.ok && this.agendaVersion === version) {
      runInAction(() => {
        this.appointments = undefined;
        this.appointmentError = "No se pudo confirmar el vínculo. Actualiza la agenda.";
      });
    }
  }

  async load() {
    if (this.loading) return this.queue;
    return this.enqueue(() => this.api.list(), data => {
      this.owners = data.owners;
      this.layout = data.layout;
      this.assistance = data.assistance;
      this.timezone = data.timezone;
      this.channelConfig = { ...data.channelConfig, ...LOCAL_CHANNEL };
      this.conversations = data.conversations;
      this.loaded = true;
      if (this.selectedId && !this.byId(this.selectedId)) this.selectedId = null;
    }, true);
  }

  private async mutate(request: () => Promise<Conversation>, sending = false): Promise<Result<Conversation>> {
    if (sending && this.sending) return { ok: false, error: "Hay un envío en curso." };
    if (sending) this.sending = true;
    try {
      return await this.enqueue(request, thread => {
        const index = this.conversations.findIndex(item => item.id === thread.id);
        if (index === -1) this.conversations.unshift(thread);
        else this.conversations[index] = thread;
      });
    } finally {
      if (sending) runInAction(() => { this.sending = false; });
    }
  }

  private state(id: string, action: ConversationAction) {
    return this.mutate(() => this.api.state(id, action));
  }

  isChannelAvailable(channel: ConversationChannel) {
    // Local threads do not require a provider connection.
    return isConversationChannel(channel);
  }

  get selectedConversation(): Conversation | undefined {
    if (!this.selectedId) return undefined;
    return this.conversations.find((conv) => conv.id === this.selectedId);
  }

  get unreadTotal(): number {
    return this.conversations.reduce(
      (sum, conv) => sum + Math.max(0, conv.unreadCount),
      0,
    );
  }

  get needsAttentionCount(): number {
    return this.conversations.filter(
      (conv) =>
        (conv.needsAttention || conv.status === "waiting") &&
        conv.status !== "closed",
    ).length;
  }

  get urgentConversations(): Conversation[] {
    return this.conversations
      .filter(
        (conv) =>
          (conv.needsAttention || conv.status === "waiting") &&
          conv.status !== "closed",
      )
      .sort(
        (a, b) =>
          b.lastActivityAt.localeCompare(a.lastActivityAt) ||
          a.id.localeCompare(b.id),
      );
  }

  get ticketStats(): {
    total: number;
    pending: number;
    inProgress: number;
    resolved: number;
  } {
    let pending = 0;
    let inProgress = 0;
    let resolved = 0;

    for (const conv of this.conversations) {
      if (conv.status === "closed") {
        resolved += 1;
      } else if (conv.status === "waiting" || conv.needsAttention) {
        pending += 1;
      } else {
        inProgress += 1;
      }
    }

    return {
      total: this.conversations.length,
      pending,
      inProgress,
      resolved,
    };
  }

  // -------------------------------------------------------------------------
  // Selection, filtering & lookups
  // -------------------------------------------------------------------------
  select(id: string | null) {
    this.selectedId = id;
    const thread = this.selectedConversation;
    if (thread && (thread.unreadCount || thread.messages.some(item => item.read === false))) {
      return this.markRead(thread.id);
    }
  }

  setSearch(q: string): void {
    this.searchQuery = q;
  }

  setInboxFilter(f: InboxFilter): void {
    this.inboxFilter = f;
  }

  setDateFilter(f: DateFilter): void {
    this.dateFilter = f;
  }

  clearFilters(): void {
    this.inboxFilter = "all";
    this.dateFilter = "all";
    this.searchQuery = "";
  }

  filteredConversations(currentOperatorId?: string): Conversation[] {
    const query = normalizeSearchText(this.searchQuery);
    const queryDigits = this.searchQuery.replace(/\D/g, "");

    return this.conversations
      .filter((conv) => {
        switch (this.inboxFilter) {
          case "needs_attention":
            if (
              conv.status === "closed" ||
              (!conv.needsAttention && conv.status !== "waiting")
            ) {
              return false;
            }
            break;
          case "mine":
            if (conv.status === "closed") return false;
            if (currentOperatorId) {
              if (conv.assignedOperatorId !== currentOperatorId) return false;
            } else if (!conv.assignedOperatorId) {
              return false;
            }
            break;
          case "unassigned":
            if (conv.status === "closed" || conv.assignedOperatorId !== null) {
              return false;
            }
            break;
          case "ai_active":
            if (
              conv.status === "closed" ||
              !conv.aiActive ||
              conv.attentionMode !== "bot"
            ) {
              return false;
            }
            break;
          case "unread":
            if (conv.unreadCount <= 0) return false;
            break;
          case "closed":
            if (conv.status !== "closed") return false;
            break;
          case "all":
          default:
            break;
        }

        if (!matchesDateFilter(conv.lastActivityAt, this.dateFilter)) {
          return false;
        }

        if (!query) return true;

        const nameMatch = normalizeSearchText(conv.contact.name).includes(query);
        const phoneMatch =
          normalizeSearchText(conv.contact.phone).includes(query) ||
          (queryDigits.length >= 3 &&
            conv.contact.phone.replace(/\D/g, "").includes(queryDigits));
        const operatorMatch = conv.assignedOperatorName
          ? normalizeSearchText(conv.assignedOperatorName).includes(query)
          : false;
        const channelMatch = conv.channel.toLowerCase().includes(query);
        const messageMatch = conv.messages.some((msg) =>
          normalizeSearchText(msg.text).includes(query),
        );

        return (
          nameMatch ||
          phoneMatch ||
          operatorMatch ||
          channelMatch ||
          messageMatch
        );
      })
      .sort(
        (a, b) =>
          b.lastActivityAt.localeCompare(a.lastActivityAt) ||
          a.id.localeCompare(b.id),
      );
  }

  byId(id: string): Conversation | undefined {
    return this.conversations.find((conv) => conv.id === id);
  }

  forOrder(order: Order): Conversation | undefined {
    if (order.conversationId) return this.byId(order.conversationId);
    return this.conversations.find(thread =>
      phonesMatch(thread.contact.phone, order.customerPhone) &&
      thread.opportunities?.some(sale => sale.orderId === order.id),
    ) ?? this.byPhone(order.customerPhone);
  }

  byPhone(phone: string): Conversation | undefined {
    return this.conversations.reduce<Conversation | undefined>((latest, thread) =>
      phonesMatch(thread.contact.phone, phone) && (!latest || thread.lastActivityAt > latest.lastActivityAt)
        ? thread : latest, undefined);
  }

  hasConversation(phone: string): boolean {
    return Boolean(this.byPhone(phone));
  }

  timelineOf(id: string): TimelineItem[] {
    const conv = this.byId(id);
    if (!conv) return [];

    const messageItems: TimelineItem[] = conv.messages.map((msg) => ({
      ...msg,
      kind: "message",
    }));

    const eventItems: TimelineItem[] = conv.events.map((ev) => ({
      id: ev.id,
      conversationId: ev.conversationId,
      text: ev.text,
      createdAt: ev.createdAt,
      kind: "event",
      eventKind: ev.kind,
    }));

    return [...messageItems, ...eventItems].sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt),
    );
  }

  // -------------------------------------------------------------------------
  // Conversation state actions
  // -------------------------------------------------------------------------
  toggleStar(id: string) { return this.state(id, { action: "toggleStar" }); }
  markRead(id: string) { return this.state(id, { action: "markRead" }); }
  markUnread(id: string) { return this.state(id, { action: "markUnread" }); }
  requestHuman(id: string) { return this.state(id, { action: "requestHuman" }); }
  takeOver(id: string) { return this.state(id, { action: "takeOver" }); }
  assign(id: string, operatorId: string | null) {
    return operatorId ? this.state(id, { action: "assign", operatorId }) : this.returnToBot(id);
  }
  returnToBot(id: string) { return this.state(id, { action: "returnToBot" }); }
  closeConversation(id: string) { return this.state(id, { action: "close" }); }
  reopenConversation(id: string) { return this.state(id, { action: "reopen" }); }

  private async send(text: string, request: () => Promise<Conversation>): Promise<Result<Conversation>> {
    if (!text.trim()) return { ok: false, error: "Escribe un mensaje antes de enviar." };
    if (text.trim().length > 4096) return { ok: false, error: "El mensaje supera los 4096 caracteres." };
    return this.mutate(request, true);
  }

  sendAgentMessage(id: string, text: string) {
    return this.send(text, () => this.api.message(id, text.trim(), false));
  }

  addInternalNote(id: string, text: string) {
    return this.send(text, () => this.api.message(id, text.trim(), true));
  }

  inbound(input: InboundMessage) {
    return this.send(input.text, () => this.api.inbound({ ...input, operationId: input.operationId ?? crypto.randomUUID(), text: input.text.trim() }));
  }

  async sendCustomerMessage(id: string, text: string): Promise<Result<Conversation>> {
    const thread = this.byId(id);
    if (!thread) return { ok: false, error: "La conversación ya no existe." };
    const result = await this.inbound({ channel: thread.channel, phone: thread.contact.phone, text });
    if (result.ok && this.selectedId === id) await this.markRead(id);
    return result;
  }

  sendOrderReceiptToChat(order: Order, text: string, conversationId?: string) {
    return this.mutate(() => this.api.receipt(order.id, text, conversationId), true);
  }

  notifyOrderEvent(order: Order, eventType: OrderNotificationEventType) {
    return this.mutate(() => this.api.orderEvent(order.id, eventType));
  }

  get stages() {
    return this.layout?.stages.map(style => ({
      ...PIPELINE_STAGES.find(stage => stage.id === style.id)!, ...style,
    })) ?? PIPELINE_STAGES;
  }

  publishLayout(version: number, stages: StageStyle[]) {
    return this.enqueue(async () => {
      try {
        return await this.api.publishLayout(version, stages);
      } catch (error) {
        if (error instanceof AccessError && error.status === 409) {
          throw new Error("Otro administrador publicó cambios. Actualiza las etapas y revisa la nueva versión.");
        }
        if (error instanceof AccessError && error.status === 400) {
          throw new Error("Revisa los nombres y colores de las cinco etapas.");
        }
        throw error;
      }
    }, layout => { this.layout = layout; });
  }

  setAssistance(enabled: boolean, rules?: AssistanceSettings["rules"], version = this.assistance.version) {
    return this.enqueue(async () => {
      try {
        return await this.api.setAssistance(version, enabled, rules);
      } catch (error) {
        if (error instanceof AccessError && error.status === 409) {
          throw new Error("Otro administrador cambió la asistencia. Cierra el panel y actualiza el tablero.");
        }
        throw error;
      }
    }, settings => { this.assistance = settings; });
  }

  async changeOpportunity(id: string, command: OpportunityCommand) {
    if (this.saving) return { ok: false as const, error: "Espera a que termine el cambio anterior." };
    return this.mutate(async () => {
      try {
        return await this.api.opportunity(id, command);
      } catch (error) {
        if ("assistanceVersion" in command && error instanceof AccessError) {
          if (error.status === 409) throw new Error("El hilo o la configuración cambiaron. Actualiza antes de volver a analizar.");
          if (error.status === 400) throw new Error("Falta contexto o tiempo de espera. Actualiza y revisa la sugerencia.");
        }
        if (error instanceof AccessError && error.status === 409) {
          throw new Error("La conversación cambió o el pedido ya está vinculado. Actualiza y revisa el historial antes de continuar.");
        }
        if (error instanceof AccessError && error.status === 400) {
          throw new Error("Revisa la acción, el responsable y el estado del pedido antes de continuar.");
        }
        throw error;
      }
    });
  }

  get pipelineOverrides() {
    const overrides: Record<string, PipelineOverrideEntry> = {};
    for (const thread of this.conversations) {
      if (thread.pipelineOverride) overrides[thread.id] = thread.pipelineOverride;
    }
    return overrides;
  }

  effectivePipelineStage(
    conv: Conversation,
    linkedOrders: Order[],
  ): PipelineStageId | null {
    const autoStage = derivePipelineStage(conv, linkedOrders);
    if (autoStage === null) {
      return null;
    }
    const override = this.pipelineOverrides[conv.id];
    if (override && override.autoSnapshot === autoStage) {
      return override.stage;
    }
    return autoStage;
  }
  setPipelineStageOverride(id: string, stage: PipelineStageId, autoSnapshot: PipelineStageId) {
    return this.state(id, { action: "pipelineOverride", pipelineOverride: { stage, autoSnapshot } });
  }

  async resetPipelineOverrides() {
    for (const id of Object.keys(this.pipelineOverrides)) {
      const result = await this.state(id, { action: "pipelineOverride", pipelineOverride: null });
      if (!result.ok) break;
    }
  }

  effectiveCrmStage(conv: Conversation, linkedOrders: Order[]): CrmStageId {
    return this.byId(conv.id)?.crmStageOverride ?? deriveCrmStage(conv, linkedOrders);
  }

  isCrmManual(id: string) { return Boolean(this.byId(id)?.crmStageOverride); }

  setCrmStageOverride(id: string, stage: CrmStageId) {
    return this.state(id, { action: "crmStageOverride", crmStageOverride: stage });
  }

  resetCrmStageOverride(id: string) {
    return this.state(id, { action: "crmStageOverride", crmStageOverride: null });
  }

  saveContactNotes(id: string, notes: string) {
    return this.state(id, { action: "saveContactNotes", notes: notes.trim() });
  }

  updateChannelConfig(patch: Partial<ChannelConfigState>) {
    const clean = { ...patch } as Partial<ChannelConfigState> & { apiKey?: unknown };
    delete clean.apiKey;
    if ("whatsappConnected" in clean) clean.whatsappConnected = LOCAL_CHANNEL.whatsappConnected;
    if ("modelName" in clean) clean.modelName = LOCAL_CHANNEL.modelName;
    return this.enqueue(() => this.api.configure(clean), config => {
      this.channelConfig = { ...config, ...LOCAL_CHANNEL };
    });
  }

  toggleMasterAutoReply() {
    return this.updateChannelConfig({ masterAutoReply: !this.channelConfig.masterAutoReply });
  }
}
