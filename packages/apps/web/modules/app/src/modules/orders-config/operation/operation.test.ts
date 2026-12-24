import { describe, expect, it, vi } from "vitest";
import {
  incidentsApi,
  PedidosOperationApiError,
  type ConversationsApi,
  type PedidosOperationApi,
  type PedidosOperationPolicy,
  type PedidosOperationWorkspace,
} from "../api/pedidosOperationApi";
import { canAccessPedidosSection } from "./sections";
import { getOrderPermissions } from "./domain/permissions";
import { CARRIERS, carrierByName } from "./domain/carrierDirectory";
import { OrdersStore } from "./stores/OrdersStore";
import { IncidentStore } from "./stores/IncidentStore";
import { CatalogStore } from "./stores/CatalogStore";
import { ConversationsStore } from "./stores/ConversationsStore";
import {
  DEFAULT_CHANNEL_CONFIG,
  type Conversation,
  classifyIntention,
  computeConversationAnalytics,
  deriveCrmStage,
  derivePipelineStage,
  formatOrderNotificationMessage,
  generateLocalBotReply,
  phonesMatch,
} from "./domain/conversationsDomain";
import {
  getProfilePreset,
  readActiveBusinessProfile,
  writeActiveBusinessProfile,
} from "./domain/profilePresets";
import {
  DEFAULT_CARRIER_PREFERENCES,
  getDefaultCarrier,
  getEnabledCarriers,
  getFavoriteCarrier,
  setFavoriteCarrier,
  toggleCarrierEnabled,
} from "./domain/carrierSelection";
import {
  CATALOG_CATEGORIES,
  generateCatalogCsvTemplate,
  parseCatalogBulkText,
} from "./domain/catalogDomain";
import {
  buildAnalyticsCsv,
  computeAnalyticsKPIs,
  computeChannelBreakdown,
  computeModalityBreakdown,
  computePaymentStatusStats,
  presetToRange,
} from "./domain/analyticsUtils";
import {
  buildPaymentLink,
  buildPaymentMessage,
  generateQrSvgDataUrl,
} from "./domain/orderBilling";
import { formatCOP, orderTiming, type Order, type PaymentJournalEntry, type SavedCustomerAddress } from "./domain/order";
import { moneyDifference, parseMoney } from "./domain/money";

function makeServerOrder(overrides: Partial<Order> = {}): Order {
  const nowIso = "2026-12-04T12:00:00.000Z";
  return {
    id: "ord-srv-1",
    code: "P-001",
    version: 1,
    configVersion: 1,
    currency: "COP",
    customerName: "Laura Gómez",
    customerPhone: "+57 310 555 1234",
    items: [
      { id: "it-1", name: "Combo Clásico", quantity: 2, unitPrice: 28000 },
    ],
    extraCharges: [],
    shippingFee: 7000,
    subtotal: 56000,
    total: 63000,
    modality: "delivery",
    address: {
      street: "Calle 80 #15-20",
      city: "Bogotá",
      department: "Bogotá D.C.",
    },
    paymentMethod: "cash",
    paid: false,
    channel: "operator",
    stage: "new",
    scheduledFor: null,
    urgent: false,
    deliveryAttempts: [],
    statusHistory: [
      {
        id: "ev-1",
        stage: "new",
        label: "Order created",
        at: nowIso,
        operator: "Admin Test",
      },
    ],
    automations: [],
    operatorTrail: [
      {
        id: "aud-1",
        operator: "Admin Test",
        action: "Created order",
        at: nowIso,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

function makePolicy(
  overrides: Partial<PedidosOperationPolicy> = {},
): PedidosOperationPolicy {
  return {
    version: 1,
    profile: "food",
    modalities: ["delivery", "pickup", "onsite"],
    onSiteMode: "table_or_zone",
    hasOwnCourier: true,
    carriers: [
      { id: "servientrega", name: "Servientrega", enabled: true, isDefault: true },
      { id: "coordinadora", name: "Coordinadora", enabled: true, isDefault: false },
      { id: "interrapidisimo", name: "Inter Rapidísimo", enabled: false, isDefault: false },
      { id: "envia", name: "Envía", enabled: false, isDefault: false },
      { id: "tcc", name: "TCC", enabled: false, isDefault: false },
      { id: "deprisa", name: "Deprisa", enabled: false, isDefault: false },
      { id: "domina", name: "Domina", enabled: false, isDefault: false },
    ],
    shippingPricingMode: "fixed",
    flatShippingFee: 7000,
    freeShippingThreshold: 60000,
    minimumOrderActive: false,
    minimumOrderAmount: 0,
    paymentMethods: ["cash_on_delivery", "bank_transfer"],
    allowedOrderPaymentMethods: ["cod", "transfer"],
    requirePrepaymentBeforePrep: false,
    cancellationLimit: "before_preparation",
    outOfHoursPolicy: "reject",
    outOfHoursAutoReply: false,
    outOfHoursMessage: "",
    openNow: true,
    usingPublishedSnapshot: true,
    ...overrides,
  };
}

function makeWorkspace(
  orders: Order[] = [],
  addresses: SavedCustomerAddress[] = [],
  journal: PaymentJournalEntry[] = [],
  overrides: Partial<PedidosOperationWorkspace> = {},
): PedidosOperationWorkspace {
  return {
    boardLayout: null,
    business: {
      id: "biz-srv-1",
      name: "Bistro Test",
      currency: "COP",
      timezone: "America/Bogota",
    },
    actor: {
      name: "Admin Test",
      email: "admin@test.com",
      role: "admin",
      stages: ["confirmation", "preparation", "dispatch"],
      canCollectCash: true,
    },
    configVersion: 1,
    configReady: true,
    modalities: ["delivery", "pickup", "onsite"],
    onSiteMode: "table_or_zone",
    fulfillment: {
      hasOwnCourier: true,
      carriers: [],
      pickupMode: "eventual",
      confirmationMode: "manual",
      whatsappNumber: "",
      riskThresholdActive: false,
      maxShippingCostRisk: 0,
      shippingPricingMode: "fixed",
      flatShippingFee: 7000,
      freeShippingThreshold: 60000,
      minimumOrderActive: false,
      minimumOrderAmount: 0,
    },
    payments: {
      methods: ["cash_on_delivery", "bank_transfer"],
      requireTransferReceipt: false,
      requirePrepaymentBeforePrep: false,
      confirmationExpiryAction: "alert_only",
      cancellationLimit: "before_preparation",
    },
    sla: {
      confirmationMinutes: 5,
      preparationMinutes: 20,
      dispatchMinutes: 30,
      urgencyThresholdMinutes: 15,
      outOfHoursPolicy: "reject",
      outOfHoursAutoReply: false,
      outOfHoursMessage: "",
    },
    policy: makePolicy(),
    orders,
    addresses,
    journal,
    ...overrides,
  };
}

function makeMockOperationApi(
  initialWorkspace: PedidosOperationWorkspace = makeWorkspace(),
): {
  api: { [K in keyof PedidosOperationApi]: ReturnType<typeof vi.fn<PedidosOperationApi[K]>> };
} {
  const api = {
    saveBoardLayout: vi.fn<PedidosOperationApi["saveBoardLayout"]>(),
    getWorkspace: vi.fn<PedidosOperationApi["getWorkspace"]>().mockResolvedValue(initialWorkspace),
    listOrders: vi.fn<PedidosOperationApi["listOrders"]>().mockResolvedValue(initialWorkspace.orders),
    getOrder: vi.fn<PedidosOperationApi["getOrder"]>(),
    verifyOrderCreation: vi.fn<PedidosOperationApi["verifyOrderCreation"]>(),
    createOrder: vi.fn<PedidosOperationApi["createOrder"]>(),
    transitionOrder: vi.fn<PedidosOperationApi["transitionOrder"]>(),
    updateLogistics: vi.fn<PedidosOperationApi["updateLogistics"]>(),
    scheduleOrder: vi.fn<PedidosOperationApi["scheduleOrder"]>(),
    recordDeliveryFailure: vi.fn<PedidosOperationApi["recordDeliveryFailure"]>(),
    closeDelivery: vi.fn<PedidosOperationApi["closeDelivery"]>(),
    recordPayment: vi.fn<PedidosOperationApi["recordPayment"]>(),
    cancelOrder: vi.fn<PedidosOperationApi["cancelOrder"]>(),
    listAddresses: vi.fn<PedidosOperationApi["listAddresses"]>().mockResolvedValue([]),
    upsertAddress: vi.fn<PedidosOperationApi["upsertAddress"]>(),
    listJournal: vi.fn<PedidosOperationApi["listJournal"]>().mockResolvedValue([]),
  };
  return { api };
}

describe("confirmation and preparation", () => {
  const workflow = {
    mode: "manual", receiptRequired: true, highFreight: false, confirmationMinutes: 5,
    dueAt: "2026-12-04T12:05:00.000Z", expiryAction: "alert_only",
    preparationMinutes: 10, urgencyThresholdMinutes: 4,
  } as const;

  it("distinguishes alerts from automatic cancellation and ignores scheduled orders", () => {
    const order = makeServerOrder({ workflow });
    const now = new Date(workflow.dueAt);
    expect(orderTiming(order, now)).toMatchObject({ late: true, cancelling: false });
    expect(orderTiming(order, now).message).toContain("Verificar comprobante");
    expect(orderTiming({ ...order, workflow: { ...workflow, expiryAction: "auto_cancel" } }, now).cancelling).toBe(true);
    expect(orderTiming({ ...order, scheduledFor: workflow.dueAt }, now).message).toBe("");
    expect(orderTiming(makeServerOrder(), now).message).toBe("");
  });

  it("starts preparation time at the stage change, independently of time spent confirming", () => {
    const order = makeServerOrder({ stage: "preparing", workflow });
    order.statusHistory.push({ ...order.statusHistory[0], stage: "preparing", at: "2026-12-04T12:20:00.000Z" });
    expect(orderTiming(order, new Date("2026-12-04T12:21Z")).message).toBe("");
    expect(orderTiming(order, new Date("2026-12-04T12:24Z")).message).toBe("Urgente en cola");
    expect(orderTiming(order, new Date("2026-12-04T12:30Z")).message).toBe("Preparación fuera de tiempo");
  });

  it("requires a reference and does not count it as a payment", async () => {
    const order = makeServerOrder({ workflow, paymentMethod: "transfer" });
    const policy = makePolicy({ requirePrepaymentBeforePrep: true });
    const { api } = makeMockOperationApi(makeWorkspace([order], [], [], { policy }));
    const store = new OrdersStore("biz-srv-1", "food", { role: "admin", getToken: () => "token", api });
    await store.loadFromServer();
    expect((await store.advanceOrder(order.id, "Admin")).ok).toBe(false);
    expect(api.transitionOrder).not.toHaveBeenCalled();
    api.transitionOrder.mockResolvedValueOnce({ ...order, stage: "confirmed", version: 2 });
    expect((await store.moveOrder(order.id, "confirmed", "Admin", undefined, "  TR-550  ")).ok).toBe(true);
    expect(api.transitionOrder).toHaveBeenCalledWith("token", "biz-srv-1", "admin", order.id, {
      expectedVersion: 1, toStage: "confirmed", note: "TR-550",
    });
    expect((await store.advanceOrder(order.id, "Admin")).ok).toBe(false);
    expect(api.transitionOrder).toHaveBeenCalledTimes(1);
    expect(api.recordPayment).not.toHaveBeenCalled();
  });
});

function conversationFixture(businessId: string) {
  const now = new Date().toISOString();
  const thread: Conversation = {
    id: "thread", businessId, version: 1, channel: "whatsapp",
    contact: { name: "Carlos", phone: "+57 300 912 4401", avatarColor: "#475569" },
    status: "open", attentionMode: "bot", needsAttention: false, aiActive: true, unreadCount: 0, starred: false,
    assignedOperatorId: null, assignedOperatorName: null, lastActivityAt: now, createdAt: now, updatedAt: now,
    messages: [], events: [], pipelineOverride: null, crmStageOverride: null,
  };
  const response = (fields: Partial<Conversation>) => {
    Object.assign(thread, fields);
    return structuredClone(thread);
  };
  const append = (text: string, author: "agent" | "customer" | "bot", isInternalNote = false, orderId?: string) => {
    thread.messages.push({ id: String(thread.messages.length), conversationId: thread.id, author, text,
      createdAt: now, isInternalNote, orderId });
    return response({ attentionMode: "human" });
  };
  const api = {
    list: vi.fn<ConversationsApi["list"]>().mockResolvedValue({ conversations: [], channelConfig: DEFAULT_CHANNEL_CONFIG, owners: [], layout: null, assistance: { version: 0, enabled: false }, timezone: "America/Bogota" }),
    appointments: vi.fn<ConversationsApi["appointments"]>(), setAppointment: vi.fn<ConversationsApi["setAppointment"]>(),
    publishLayout: vi.fn(),
    setAssistance: vi.fn<ConversationsApi["setAssistance"]>(),
    opportunity: vi.fn<ConversationsApi["opportunity"]>(),
    inbound: vi.fn<ConversationsApi["inbound"]>(async input => append(input.text, "customer")),
    message: vi.fn<ConversationsApi["message"]>(async (_id, text, note) => append(text, "agent", note)),
    state: vi.fn<ConversationsApi["state"]>(async (_id, input) => {
      if (input.action === "pipelineOverride") return response({ pipelineOverride: input.pipelineOverride });
      if (input.action === "crmStageOverride") return response({ crmStageOverride: input.crmStageOverride });
      return response({ attentionMode: "bot" });
    }),
    receipt: vi.fn<ConversationsApi["receipt"]>(async (orderId, text) => append(text, "agent", false, orderId)),
    orderEvent: vi.fn<ConversationsApi["orderEvent"]>(async orderId => append("Notification", "bot", false, orderId)),
    configure: vi.fn<ConversationsApi["configure"]>(async patch => ({ ...DEFAULT_CHANNEL_CONFIG, ...patch })),
  };
  const store = new ConversationsStore(businessId, { role: "admin", withToken: call => call("token") }, api);
  return { store, api };
}

describe("ConversationsStore server persistence", () => {
  it("matches full country codes and opens the source chat even if another channel was more recent", async () => {
    const { store } = conversationFixture("business");
    await store.sendOrderReceiptToChat(makeServerOrder(), "Resumen");
    const source = store.conversations[0];
    const customerPhone = "3009124401";
    const recent: Conversation = { ...source, id: "second", channel: "instagram", lastActivityAt: "2099-01-01T00:00:00.000Z" };
    store.conversations.push(recent);
    expect(phonesMatch("+1 3009124401", customerPhone)).toBe(false);
    expect(store.byPhone(customerPhone)?.id).toBe(recent.id);
    expect(store.forOrder(makeServerOrder({ conversationId: source.id, customerPhone }))?.id).toBe(source.id);
    expect(store.forOrder(makeServerOrder({ conversationId: "missing", customerPhone }))).toBeUndefined();
  });

  it("discards late Agenda responses after access changes and clears stale results on errors", async () => {
    const { store, api } = conversationFixture("business");
    let finish!: () => void;
    api.appointments.mockImplementationOnce(() => new Promise(resolve => {
      finish = () => resolve({ appointments: [] });
    })).mockResolvedValueOnce({ appointments: null });
    const slow = store.loadAppointments();
    await store.loadAppointments();
    finish();
    await slow;
    expect(store.appointments).toBeNull();
    api.appointments.mockRejectedValueOnce(new Error("network"));
    await store.loadAppointments();
    expect(store.appointments).toBeUndefined();
    expect(store.appointmentError).toContain("Agenda");
  });

  it("loads without seeds, guards double sends and propagates a failed write without changing messages", async () => {
    const { store, api } = conversationFixture("business");
    const loading = store.load();
    expect(store.loading).toBe(true);
    await loading;
    expect(store.loaded).toBe(true);
    expect(store.conversations).toEqual([]);
    await store.inbound({ channel: "whatsapp", phone: "3009124401", text: "Hola" });
    const send = store.sendAgentMessage("thread", " Respuesta ");
    expect(store.sending).toBe(true);
    expect((await store.sendAgentMessage("thread", "Respuesta")).ok).toBe(false);
    await send;
    expect(api.message).toHaveBeenCalledExactlyOnceWith("thread", "Respuesta", false);
    expect(store.sending).toBe(false);
    await store.addInternalNote("thread", "Privada");
    expect(store.conversations[0].messages.at(-1)?.isInternalNote).toBe(true);
    api.message.mockRejectedValueOnce(new Error("Servicio no disponible"));
    expect((await store.sendAgentMessage("thread", "Error")).ok).toBe(false);
    expect(store.error).toBe("Servicio no disponible");
    expect(store.conversations[0].messages).toHaveLength(3);
    expect(store.saving).toBe(false);
    api.list.mockRejectedValueOnce(new PedidosOperationApiError("forbidden", 403, "Forbidden"));
    await store.load();
    expect(store.error).toContain("permiso");
    expect(store.conversations).toEqual([]);
  });

  it("applies only saved settings and keeps the last value on error", async () => {
    const { store, api } = conversationFixture("business");
    await store.toggleMasterAutoReply();
    expect(api.configure).toHaveBeenCalledWith({ masterAutoReply: false });
    expect(store.channelConfig.masterAutoReply).toBe(false);
    api.configure.mockRejectedValueOnce(new Error("No se pudo guardar"));
    expect((await store.updateChannelConfig({ masterAutoReply: true })).ok).toBe(false);
    expect(store.channelConfig.masterAutoReply).toBe(false);
  });
});

describe("Pedidos operational stores and MongoDB persistence integration", () => {
  it("only requests activation on manual action and reads automatic activation from the server", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    const due = makeServerOrder({ scheduledFor: "2026-12-04T12:00:01Z" });
    const future = makeServerOrder({ id: "manual", scheduledFor: "2026-12-04T12:10:00Z" });
    const active = { ...due, scheduledFor: null, version: 2 };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(makeWorkspace([due, future])))
      .mockResolvedValueOnce(Response.json(makeWorkspace([due, future])))
      .mockResolvedValueOnce(Response.json(makeWorkspace([active, future])))
      .mockResolvedValueOnce(Response.json({ ...future, scheduledFor: null, version: 2 }));
    vi.stubGlobal("fetch", fetch);
    try {
      const store = new OrdersStore("biz-srv-1", "food", { role: "admin", getToken: () => "token" });
      await store.loadFromServer();
      await vi.advanceTimersByTimeAsync(15_000);
      await store.loadFromServer();
      expect(store.scheduledOrders).toHaveLength(2);
      await store.loadFromServer();
      expect(store.scheduledOrders.map(order => order.id)).toEqual([future.id]);
      expect(store.byId(due.id)?.version).toBe(2);
      expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "GET"]);

      const beforeActivation = store.orders;
      expect((await store.activateScheduledOrder(future.id, "Admin")).ok).toBe(true);
      expect(store.orders).not.toBe(beforeActivation);
      expect(store.byId(future.id)?.scheduledFor).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(4);
      expect(fetch).toHaveBeenLastCalledWith(
        expect.stringMatching(/\/operation\/admin\/orders\/manual\/schedule$/),
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ expectedVersion: future.version, scheduledFor: null }),
        }),
      );
      expect(store.scheduledOrders).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("preserves decimal prices, fees and cash in the order request", async () => {
    const { api } = makeMockOperationApi(makeWorkspace([], [], []));
    const store = new OrdersStore("biz-money", "food", { role: "admin", getToken: () => "token", api });
    await store.loadFromServer();
    api.listJournal.mockResolvedValueOnce([]);
    api.createOrder.mockResolvedValueOnce(makeServerOrder({ total: 75000.75, paid: true }));
    const result = await store.createOrder({
      customerName: "Test Customer", customerPhone: "3112223344", modality: "delivery",
      address: { street: "Calle 1" }, paymentMethod: "cash", paid: true, paidWith: 75000.75,
      items: [{ name: "Coffee", quantity: 3, unitPrice: 25000.15 }],
      extraCharges: [{ label: "Packaging", amount: 0.2 }], shippingFee: 0.1,
    }, "Admin");
    expect(result.ok).toBe(true);
    expect(api.listJournal).toHaveBeenCalledWith("token", "biz-money", "admin", store.orders[0].id);
    expect(api.createOrder.mock.calls[0][3]).toMatchObject({
      items: [{ quantity: 3, unitPrice: 25000.15 }], extraCharges: [{ amount: 0.2 }],
      shippingFee: 0.1, paidWith: 75000.75,
    });
  });

  it("keeps cents through delivery and rejects insufficient cash before moving the order", async () => {
    const store = new OrdersStore(`money-${Date.now()}`);
    const result = await store.createOrder({
      customerName: "Test Customer", customerPhone: "3112223344", modality: "delivery",
      address: { street: "Calle 1" }, paymentMethod: "cod", paidWith: 75000.5,
      items: [{ name: "Coffee", quantity: 3, unitPrice: 25000.15 }],
    }, "Admin");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { id } = result.order;
    expect(result.order).toMatchObject({ subtotal: 75000.45, total: 75000.45, paidWith: 75000.5 });
    for (const stage of ["confirmed", "preparing", "ready", "in_transit"] as const) {
      expect((await store.moveOrder(id, stage, "Admin")).ok).toBe(true);
    }
    expect((await store.deliverOrder(id, "Admin", { receivedAmount: 75000.44 })).ok).toBe(false);
    expect(store.byId(id)?.stage).toBe("in_transit");
    const delivery = await store.deliverOrder(id, "Admin", { receivedAmount: 75000.5 });
    expect(delivery.order?.paymentClosing?.changeAmount).toBe(0.05);
  });

  it("validates cents and formats exact cash, shortfalls and change without binary noise", () => {
    expect(buildPaymentMessage(makeServerOrder({ total: 75000.45000000001 }), "Tienda")).toContain("$ 75.000,45");
    expect(parseMoney("75000.45")).toBe(75000.45);
    expect(parseMoney("75000.449")).toBeNull();
    expect(parseMoney("-10")).toBeNull();
    expect(moneyDifference(75000.45, 75000.45000000001)).toBe(0);
    expect(moneyDifference(75000.44, 75000.45)).toBe(-0.01);
    expect(formatCOP(75000.45000000001)).toBe("$ 75.000,45");
    expect(formatCOP(0.05)).toBe("$ 0,05");
    expect(formatCOP(75000)).toBe("$ 75.000");
  });

  it("fresh OrdersStore, IncidentStore and ConversationsStore start completely empty with zero demo seeding", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const store = new OrdersStore(`test-empty-orders-${suffix}`);
    expect(store.orders).toEqual([]);
    expect(store.savedAddresses).toEqual([]);
    expect(store.paymentJournal).toEqual([]);
    expect(store.columns.length).toBe(5);

    const incidents = new IncidentStore(incidentsApi("empty", {
      role: "admin", withToken: call => call("token"),
    }), store, "America/Bogota");
    expect(incidents.incidents).toEqual([]);

    const conversations = conversationFixture(`test-empty-conv-${suffix}`).store;
    expect(conversations.conversations).toEqual([]);

    // Creating an order still computes totals, respects saveAddressToCrm, supports payment links/QR and delivery failure
    const addedCol = await store.addColumn("Empaque especial", "#6366F1");
    expect(addedCol.ok).toBe(true);
    expect(store.columns.length).toBe(6);

    const createdRes = await store.createOrder(
      {
        customerName: "Laura Gómez",
        customerPhone: "+57 310 555 1234",
        modality: "delivery",
        items: [{ id: "i1", name: "Combo Clásico", quantity: 2, unitPrice: 28000 }],
        extraCharges: [{ id: "e1", label: "Empaque térmico", amount: 3000 }],
        shippingFee: 7000,
        paymentMethod: "cash",
        paid: false,
        paidWith: 80000,
        carrier: "Envío propio",
        courierName: "Javier Moto 04",
        address: { street: "Calle 80 #15-20", city: "Bogotá", department: "Bogotá D.C." },
        saveAddressToCrm: false,
      },
      "Operador Test",
    );

    expect(createdRes.ok).toBe(true);
    if (!createdRes.ok) return;
    const created = createdRes.order;

    expect(created.subtotal).toBe(56000);
    expect(created.total).toBe(66000);
    expect(created.stage).toBe("new");
    expect(created.version).toBe(1);
    expect(created.courierName).toBe("Javier Moto 04");
    expect(store.getCustomerAddresses("+57 310 555 1234").length).toBe(0);

    const shareable = { ...created, receiptId: "receipt-123" };
    const paymentLink = buildPaymentLink(shareable, "https://app.necto.test", "biz-123");
    expect(paymentLink).toBe("https://app.necto.test/checkout?org=biz-123&receipt=receipt-123");
    expect(buildPaymentLink(created, undefined, "biz-123")).toBe("");
    expect(buildPaymentLink({ ...shareable, paid: true }, undefined, "biz-123")).toBe("");
    expect(buildPaymentLink({ ...shareable, stage: "cancelled" }, undefined, "biz-123")).toBe("");

    const msg = buildPaymentMessage(shareable, "Negocio Test", "https://app.necto.test", "biz-123");
    expect(msg).toContain(paymentLink);
    expect(msg).toContain("demostración");
    expect(msg).not.toContain("pago seguro");
    expect(msg).toContain(created.code);
    expect(generateQrSvgDataUrl(paymentLink)).toMatch(/^data:image\/svg\+xml/);

    await store.recordPayment(created.id, "Operador Test");
    expect(store.byId(created.id)?.paid).toBe(true);

    const failedRes = await store.recordDeliveryFailure(
      created.id,
      {
        motive: "no_answer",
        motiveLabel: "Destinatario no contesta",
        detail: "Se llamó tres veces",
        outcome: "retry",
      },
      "Operador Test",
    );
    expect(failedRes.ok).toBe(true);
    expect(failedRes.order?.stage).toBe("ready");
    expect(failedRes.order?.deliveryAttempts.length).toBe(1);
    expect(failedRes.order?.notes).toContain("[Novedad Logística");
  });

  it("server-backed OrdersStore hydrates from getWorkspace, sends Idempotency-Key & expectedVersion, closes delivery, records failures, cancels, and reloads on 409 stale-order", async () => {
    const initialAddress: SavedCustomerAddress = {
      id: "addr-1",
      phone: "+57 310 555 1234",
      customerName: "Laura Gómez",
      address: { street: "Calle 80 #15-20", city: "Bogotá" },
      updatedAt: "2026-12-04T11:00:00.000Z",
    };
    const initialOrder = makeServerOrder({ id: "ord-1", code: "P-001", version: 1, stage: "new" });
    const { api } = makeMockOperationApi(makeWorkspace([initialOrder], [initialAddress], []));

    const store = new OrdersStore("biz-srv-1", "food", {
      role: "admin",
      getToken: () => "tok-admin",
      api,
    });

    // Before loadFromServer, store starts empty and never reads fake demo orders
    expect(store.orders).toEqual([]);
    expect(store.loaded).toBe(false);

    await store.loadFromServer();
    expect(api.getWorkspace).toHaveBeenCalledWith("tok-admin", "biz-srv-1", "admin");
    expect(store.loaded).toBe(true);
    expect(store.orders.length).toBe(1);
    expect(store.savedAddresses.length).toBe(1);

    // 1. Create order with Idempotency-Key
    const createdServerOrder = makeServerOrder({
      id: "ord-2",
      code: "P-002",
      version: 1,
      stage: "new",
      customerName: "Carlos Méndez",
      customerPhone: "+57 300 987 6543",
    });
    api.createOrder.mockResolvedValueOnce(createdServerOrder);

    const createRes = await store.createOrder(
      {
        customerName: "Carlos Méndez",
        customerPhone: "+57 300 987 6543",
        modality: "delivery",
        items: [{ name: "Combo Clásico", quantity: 2, unitPrice: 28000 }],
        shippingFee: 7000,
        paymentMethod: "cash",
        address: { street: "Carrera 7 # 45-10" },
      },
      "Admin Test",
    );
    expect(createRes.ok).toBe(true);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
    const createKey = api.createOrder.mock.calls[0][4];
    expect(createKey).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(store.byId("ord-2")?.code).toBe("P-002");

    // 2. Advance order sends expectedVersion
    const confirmedOrder = makeServerOrder({ ...createdServerOrder, stage: "confirmed", version: 2 });
    api.transitionOrder.mockResolvedValueOnce(confirmedOrder);
    const advRes = await store.advanceOrder("ord-2", "Admin Test");
    expect(advRes.ok).toBe(true);
    expect(api.transitionOrder).toHaveBeenCalledWith("tok-admin", "biz-srv-1", "admin", "ord-2", {
      expectedVersion: 1,
      toStage: "confirmed",
    });
    expect(store.byId("ord-2")?.version).toBe(2);

    // 3. Record delivery failure sends expectedVersion & structured motive/outcome
    const retriedOrder = makeServerOrder({
      ...confirmedOrder,
      stage: "ready",
      version: 3,
      urgent: true,
      deliveryAttempts: [
        {
          id: "att-1",
          attemptNumber: 1,
          motive: "no_answer",
          motiveLabel: "Customer did not answer",
          detail: "No contestó citófono",
          outcome: "retry",
          returnStatus: "pending_return",
          actor: "Admin Test",
          at: "2026-12-04T12:15:00.000Z",
        },
      ],
    });
    api.recordDeliveryFailure.mockResolvedValueOnce(retriedOrder);
    const failRes = await store.recordDeliveryFailure(
      "ord-2",
      {
        motive: "no_answer",
        motiveLabel: "Destinatario no contesta",
        detail: "No contestó citófono",
        outcome: "retry",
      },
      "Admin Test",
    );
    expect(failRes.ok).toBe(true);
    expect(api.recordDeliveryFailure).toHaveBeenCalledWith("tok-admin", "biz-srv-1", "admin", "ord-2", {
      expectedVersion: 2,
      motive: "no_answer",
      detail: "No contestó citófono",
      outcome: "retry",
    });
    expect(store.byId("ord-2")?.deliveryAttempts.length).toBe(1);

    // A retry must be dispatched again before the delivery can be closed.
    expect((await store.deliverOrder("ord-2", "Admin Test", { receivedAmount: 70000 })).ok).toBe(false);
    expect(api.closeDelivery).not.toHaveBeenCalled();
    const dispatched = makeServerOrder({ ...retriedOrder, stage: "in_transit", version: 4 });
    api.transitionOrder.mockResolvedValueOnce(dispatched);
    expect((await store.advanceOrder("ord-2", "Admin Test")).ok).toBe(true);

    // 4. Close delivery with cash receipt + payment journal entry + Idempotency-Key
    const journalEntry: PaymentJournalEntry = {
      id: "jrn-1",
      reference: "COB-0001",
      businessId: "biz-srv-1",
      orderId: "ord-2",
      orderCode: "P-002",
      orderVersion: 5,
      direction: "in",
      instrument: "cash",
      currency: "COP",
      expectedAmount: 63000,
      receivedAmount: 70000,
      changeAmount: 7000,
      netAmount: 63000,
      balanceAfter: 0,
      recipientName: "Carlos Méndez",
      actorName: "Admin Test",
      actorEmail: "admin@test.com",
      cashCustodian: "Admin Test",
      createdAt: "2026-12-04T12:30:00.000Z",
    };
    const deliveredOrder = makeServerOrder({
      ...dispatched,
      stage: "delivered",
      paid: true,
      version: 5,
      paymentClosing: {
        receiptReference: "COB-0001",
        expectedAmount: 63000,
        receivedAmount: 70000,
        changeAmount: 7000,
        balance: 0,
        currency: "COP",
        recipientName: "Carlos Méndez",
        closedBy: "Admin Test",
        cashCustodian: "Admin Test",
        closedAt: "2026-12-04T12:30:00.000Z",
      },
    });
    api.closeDelivery.mockResolvedValueOnce({ order: deliveredOrder, journalEntry });

    const closeRes = await store.deliverOrder("ord-2", "Admin Test", {
      recipientName: "Carlos Méndez",
      receivedAmount: 70000,
      expectedVersion: 4,
    });
    expect(closeRes.ok).toBe(true);
    expect(api.closeDelivery).toHaveBeenCalledWith(
      "tok-admin",
      "biz-srv-1",
      "admin",
      "ord-2",
      {
        expectedVersion: 4,
        receivedAmount: 70000,
        recipientName: "Carlos Méndez",
      },
      expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/),
    );
    expect(store.byId("ord-2")?.paymentClosing?.receiptReference).toBe("COB-0001");
    expect(store.paymentJournal[0]?.reference).toBe("COB-0001");

    // 5. Cancel order with structured cause
    const cancelledOrder = makeServerOrder({
      ...initialOrder,
      stage: "cancelled",
      version: 2,
      cancellationReason: "Cliente pidió cancelar",
      cancellation: {
        cause: "customer_request",
        reason: "Cliente pidió cancelar",
        cancelledBy: "Admin Test",
        cancelledAt: "2026-12-04T12:35:00.000Z",
        refundStatus: "none",
      },
    });
    api.cancelOrder.mockResolvedValueOnce(cancelledOrder);
    const cancelRes = await store.cancelOrder(
      "ord-1",
      { cause: "customer_request", reason: "Cliente pidió cancelar" },
      "Admin Test",
    );
    expect(cancelRes.ok).toBe(true);
    expect(api.cancelOrder).toHaveBeenCalledWith("tok-admin", "biz-srv-1", "admin", "ord-1", {
      expectedVersion: 1,
      cause: "customer_request",
      reason: "Cliente pidió cancelar",
    });
    expect(store.byId("ord-1")?.cancellation?.cause).toBe("customer_request");

    // 6. On 409 stale-order, automatically reloads from server and returns clear Spanish error
    api.transitionOrder.mockRejectedValueOnce(
      new PedidosOperationApiError("validation", 409, "Stale order", {}, "stale-order"),
    );
    const staleRes = await store.moveOrder("ord-1", "confirmed", "Admin Test");
    expect(staleRes.ok).toBe(false);
    expect(staleRes.error).toBe("El pedido cambió en otro dispositivo. Actualizamos la vista.");
    expect(api.getWorkspace).toHaveBeenCalledTimes(2);

    // 7. On 403 pedidos-operation-forbidden, returns clear Spanish message
    api.getWorkspace.mockResolvedValueOnce(makeWorkspace([initialOrder], [initialAddress], []));
    await store.loadFromServer();
    api.cancelOrder.mockRejectedValueOnce(
      new PedidosOperationApiError(
        "forbidden",
        403,
        "Only an administrator can cancel an order that is in transit",
        {},
        "pedidos-operation-forbidden",
      ),
    );
    const forbiddenRes = await store.cancelOrder(
      "ord-1",
      { cause: "customer_request" },
      "Operador",
    );
    expect(forbiddenRes.ok).toBe(false);
    expect(forbiddenRes.error).toBe("Solo el administrador puede cancelar un pedido en camino.");
  });

  it.each(["pickup", "onsite", "delivery"] as const)("closes %s only through the delivery receipt", async modality => {
    const order = makeServerOrder({ modality, stage: modality === "delivery" ? "in_transit" : "ready", paid: false });
    const { api } = makeMockOperationApi(makeWorkspace([order]));
    const store = new OrdersStore("dispatch", "food", { role: "admin", getToken: () => "tok", api });
    await store.loadFromServer();
    expect((await store.moveOrder(order.id, "delivered", "Admin")).ok).toBe(false);
    expect((await store.advanceOrder(order.id, "Admin")).ok).toBe(false);
    expect(api.transitionOrder).not.toHaveBeenCalled();
    for (const options of [{}, { receivedAmount: order.total - 0.01 }, { receivedAmount: order.total, expectedVersion: 0 }]) {
      expect((await store.deliverOrder(order.id, "Admin", options)).ok).toBe(false);
    }
    expect(api.closeDelivery).not.toHaveBeenCalled();
    const delivered = makeServerOrder({
      ...order, paid: true, stage: "delivered", version: 2,
      paymentClosing: {
        receiptReference: "COB-0001", expectedAmount: order.total, receivedAmount: order.total, changeAmount: 0,
        balance: 0, currency: "COP", recipientName: "Test", closedBy: "Admin", cashCustodian: "Admin",
        closedAt: order.createdAt,
      },
    });
    api.closeDelivery.mockRejectedValueOnce(new PedidosOperationApiError("network", null, "Offline"));
    api.getOrder.mockResolvedValueOnce({ order: delivered, journal: [] });
    const close = () => store.deliverOrder(order.id, "Admin", { receivedAmount: order.total });
    const [first, duplicate] = await Promise.all([close(), close()]);
    expect(first.order?.paymentClosing?.receiptReference).toBe("COB-0001");
    expect(duplicate.ok).toBe(false);
    expect(api.closeDelivery).toHaveBeenCalledOnce();
    expect(api.getOrder).toHaveBeenCalledOnce();
    expect(store.byId(order.id)?.paid).toBe(true);
  });

  it("requires dispatch even with cash and allows dispatch without cash only for prepaid deliveries", async () => {
    const order = makeServerOrder({ modality: "pickup", stage: "ready", paid: true });
    const unpaid = makeServerOrder({ ...order, id: "unpaid", paid: false });
    const { api } = makeMockOperationApi(makeWorkspace([order, unpaid], [], [], {
      actor: { name: "Operator", email: "op@test.co", role: "operator", stages: ["dispatch"], canCollectCash: false },
    }));
    const store = new OrdersStore("dispatch", "food", { role: "operator", getToken: () => "tok", api });
    await store.loadFromServer();
    expect((await store.deliverOrder(unpaid.id, "Operator", { receivedAmount: unpaid.total })).ok).toBe(false);
    expect((await store.deliverOrder(order.id, "Operator", { receivedAmount: order.total })).ok).toBe(false);
    api.closeDelivery.mockResolvedValueOnce({ order: { ...order, stage: "delivered", version: 2 } });
    expect((await store.deliverOrder(order.id, "Operator")).ok).toBe(true);
    expect(api.closeDelivery.mock.calls[0][4]).not.toHaveProperty("receivedAmount");
    api.getWorkspace.mockResolvedValueOnce(makeWorkspace([unpaid], [], [], {
      actor: { name: "Operator", email: "op@test.co", role: "operator", stages: ["confirmation"], canCollectCash: true },
    }));
    await store.loadFromServer();
    expect((await store.deliverOrder(unpaid.id, "Operator", { receivedAmount: unpaid.total })).ok).toBe(false);
    expect(api.closeDelivery).toHaveBeenCalledOnce();
  });

  it("refuses stale actions and requires explicit corrections instead of toggling a paid order", async () => {
    const paid = makeServerOrder({ paid: true, version: 2 });
    const { api } = makeMockOperationApi(makeWorkspace([paid]));
    const store = new OrdersStore("cash", "food", { role: "admin", getToken: () => "tok", api });
    await store.loadFromServer();
    expect((await store.recordPayment(paid.id, "Admin")).ok).toBe(false);
    expect((await store.recordPayment(paid.id, "Admin", { action: "reversal", note: "  " })).ok).toBe(false);
    expect((await store.recordPayment(paid.id, "Admin", {
      action: "reversal", note: "Wrong order", expectedVersion: 1,
    })).ok).toBe(false);
    expect(api.recordPayment).not.toHaveBeenCalled();
    api.recordPayment.mockResolvedValueOnce({ order: { ...paid, paid: false, version: 3 } });
    expect((await store.recordPayment(paid.id, "Admin", { action: "reversal", note: "Wrong order" })).ok).toBe(true);
    expect(api.recordPayment.mock.calls[0][4]).toEqual({ expectedVersion: 2, paid: false, note: "Wrong order" });
  });

  it("recovers a lost refund response and prevents another refund or charge", async () => {
    const cancellation = {
      cause: "customer_request" as const, reason: "Cancelled", cancelledBy: "Admin",
      cancelledAt: "2026-12-22T17:00:00Z", refundStatus: "pending" as const,
    };
    const pending = makeServerOrder({ stage: "cancelled", cancellation, paid: true, version: 2 });
    const refunded = makeServerOrder({
      ...pending, paid: false, version: 3, cancellation: { ...cancellation, refundStatus: "refunded" },
    });
    const { api } = makeMockOperationApi();
    api.getWorkspace.mockResolvedValueOnce(makeWorkspace([pending])).mockResolvedValueOnce(makeWorkspace([refunded]));
    api.recordPayment.mockRejectedValueOnce(new PedidosOperationApiError("network", null, "Offline"));
    const store = new OrdersStore("cash", "food", { role: "admin", getToken: () => "tok", api });
    await store.loadFromServer();
    const refund = { action: "refund" as const, note: "Cash returned" };
    expect((await store.recordPayment(pending.id, "Admin", { ...refund, action: "reversal" })).ok).toBe(false);
    expect((await store.recordPayment(pending.id, "Admin", refund)).ok).toBe(true);
    expect(api.recordPayment.mock.calls[0][4]).toEqual({
      paid: false, refund: true, expectedVersion: 2, note: refund.note,
    });
    expect(store.byId(pending.id)?.cancellation?.refundStatus).toBe("refunded");
    expect((await store.recordPayment(pending.id, "Admin", refund)).ok).toBe(false);
    expect((await store.recordPayment(pending.id, "Admin")).ok).toBe(false);
    expect(api.recordPayment).toHaveBeenCalledTimes(1);
  });

  it("OrdersStore shows temporary payment verification state, reconciles dropped 200s, and reuses the idempotency key on retry", async () => {
    const unpaidOrder = makeServerOrder({
      id: "ord-pay-1",
      code: "P-001",
      total: 32000,
      subtotal: 32000,
      paid: false,
      version: 1,
    });
    const paidOrder = makeServerOrder({
      ...unpaidOrder,
      paid: true,
      version: 2,
    });
    const cashEntry = {
      id: "jr-cash-1",
      businessId: "biz-pay-1",
      orderId: "ord-pay-1",
      orderCode: "P-001",
      orderVersion: 2,
      reference: "COB-0001",
      type: "payment" as const,
      direction: "in" as const,
      instrument: "cash" as const,
      currency: "COP",
      expectedAmount: 32000,
      receivedAmount: 32000,
      changeAmount: 0,
      netAmount: 32000,
      balanceAfter: 0,
      recipientName: "Cliente",
      cashCustodian: "Admin",
      actorName: "Admin",
      actorEmail: "admin@test.co",
      actorRole: "admin" as const,
      createdAt: "2026-12-21T12:00:00.000Z",
    };

    // Case 1: POST 200 dropped, immediate workspace verification confirms paid with 1 journal entry
    const { api: api1 } = makeMockOperationApi();
    api1.getWorkspace
      .mockResolvedValueOnce(makeWorkspace([unpaidOrder], [], []))
      .mockResolvedValueOnce(makeWorkspace([paidOrder], [], [cashEntry]));
    api1.recordPayment.mockRejectedValueOnce(
      new PedidosOperationApiError("network", null, "Could not reach the service"),
    );
    const store1 = new OrdersStore("biz-pay-1", "food", {
      role: "admin",
      getToken: () => "tok-admin",
      api: api1,
    });
    await store1.loadFromServer();
    const res1 = await store1.recordPayment("ord-pay-1", "Admin");
    expect(res1.ok).toBe(true);
    expect(store1.byId("ord-pay-1")?.paid).toBe(true);
    expect(store1.isVerifyingPayment("ord-pay-1")).toBe(false);
    expect(store1.paymentJournal.length).toBe(1);

    // Case 2: POST 200 dropped AND workspace temporarily unreachable -> stays in verifying state,
    // does not suggest a duplicate charge, and retry reuses the exact same idempotency key
    const { api: api2 } = makeMockOperationApi();
    api2.getWorkspace
      .mockResolvedValueOnce(makeWorkspace([unpaidOrder], [], []))
      .mockRejectedValueOnce(new PedidosOperationApiError("network", null, "Offline"));
    api2.recordPayment
      .mockRejectedValueOnce(new PedidosOperationApiError("network", null, "Connection reset"))
      .mockResolvedValueOnce({ order: paidOrder, journalEntry: cashEntry });
    const store2 = new OrdersStore("biz-pay-2", "food", {
      role: "admin",
      getToken: () => "tok-admin",
      api: api2,
    });
    await store2.loadFromServer();
    const uncertainRes = await store2.recordPayment("ord-pay-1", "Admin");
    expect(uncertainRes.ok).toBe(false);
    expect(uncertainRes.uncertain).toBe(true);
    expect(uncertainRes.error).toContain("puede estar ya registrado");
    expect(store2.isVerifyingPayment("ord-pay-1")).toBe(true);
    expect(store2.byId("ord-pay-1")?.paid).toBe(false);

    const retryRes = await store2.recordPayment("ord-pay-1", "Admin");
    expect(retryRes.ok).toBe(true);
    expect(store2.isVerifyingPayment("ord-pay-1")).toBe(false);
    expect(store2.byId("ord-pay-1")?.paid).toBe(true);
    expect(store2.paymentJournal.length).toBe(1);
    expect(api2.recordPayment).toHaveBeenCalledTimes(2);
    const firstKey = api2.recordPayment.mock.calls[0][5];
    const secondKey = api2.recordPayment.mock.calls[1][5];
    expect(secondKey).toBe(firstKey);

    // Case 3: Waiting without manual retry -> next loadFromServer clears verifying state and shows paid
    const { api: api3 } = makeMockOperationApi();
    api3.getWorkspace
      .mockResolvedValueOnce(makeWorkspace([unpaidOrder], [], []))
      .mockRejectedValueOnce(new PedidosOperationApiError("network", null, "Offline"))
      .mockResolvedValueOnce(makeWorkspace([paidOrder], [], [cashEntry]));
    api3.recordPayment.mockRejectedValueOnce(
      new PedidosOperationApiError("timeout", null, "Timed out"),
    );
    const store3 = new OrdersStore("biz-pay-3", "food", {
      role: "admin",
      getToken: () => "tok-admin",
      api: api3,
    });
    await store3.loadFromServer();
    const pendingRes = await store3.recordPayment("ord-pay-1", "Admin");
    expect(pendingRes.uncertain).toBe(true);
    expect(store3.isVerifyingPayment("ord-pay-1")).toBe(true);

    await store3.loadFromServer();
    expect(store3.isVerifyingPayment("ord-pay-1")).toBe(false);
    expect(store3.byId("ord-pay-1")?.paid).toBe(true);
    expect(store3.paymentJournal.length).toBe(1);

    // Case 4: Confirmed 4xx error does not enter verifying state
    const { api: api4 } = makeMockOperationApi();
    api4.getWorkspace.mockResolvedValueOnce(makeWorkspace([unpaidOrder], [], []));
    api4.recordPayment.mockRejectedValueOnce(
      new PedidosOperationApiError("forbidden", 403, "Requires cash", {}, "pedidos-operation-forbidden"),
    );
    const store4 = new OrdersStore("biz-pay-4", "food", {
      role: "operator",
      getToken: () => "tok-op",
      api: api4,
    });
    await store4.loadFromServer();
    const deniedRes = await store4.recordPayment("ord-pay-1", "Operador");
    expect(deniedRes.ok).toBe(false);
    expect(deniedRes.uncertain).toBeUndefined();
    expect(store4.isVerifyingPayment("ord-pay-1")).toBe(false);
  });

  it("carrierSelection supports nullable favoriteId and safe fallback when all carriers are toggled off", () => {
    let prefs = DEFAULT_CARRIER_PREFERENCES;
    expect(getEnabledCarriers(prefs).length).toBeGreaterThan(1);
    expect(getFavoriteCarrier(prefs)?.id).toBe("coordinadora");

    const toggledFav = toggleCarrierEnabled(prefs, "coordinadora");
    expect(toggledFav.ok).toBe(true);
    if (toggledFav.ok) {
      prefs = toggledFav.value;
      expect(prefs.favoriteId).toBeNull();
      expect(getFavoriteCarrier(prefs)).toBeNull();
    }

    const withFav = setFavoriteCarrier(prefs, "tcc");
    expect(withFav.favoriteId).toBe("tcc");
    expect(withFav.enabledIds).toContain("tcc");

    const clearedFav = setFavoriteCarrier(withFav, null);
    expect(clearedFav.favoriteId).toBeNull();

    const emptyDisabled = toggleCarrierEnabled({ enabledIds: ["tcc"], favoriteId: "tcc" }, "tcc");
    expect(emptyDisabled.ok).toBe(true);
    if (emptyDisabled.ok) {
      expect(getDefaultCarrier(emptyDisabled.value)).toBeDefined();
    }
  });

  it("loads, opens and resolves incidents through the API without touching local storage", async () => {
    const session = { role: "operator" as const, withToken: <T,>(call: (token: string) => Promise<T>) => call("token") };
    const api = incidentsApi("biz", session);
    const orders = new OrdersStore("biz", undefined, session);
    const store = new IncidentStore(api, orders, "America/Bogota");
    const order = makeServerOrder();
    const pending = {
      id: "attempt", orderId: order.id, orderNumber: order.code, orderVersion: 1, status: "pending",
      trackingNumber: "50000112926", createdAt: order.createdAt, motive: "wrong_address", outcome: "retry",
    };
    const sibling = { ...pending, id: "previous", status: "resolved" };
    const open = { ...pending, status: "open", orderVersion: 2 };
    const data = { resolution: "new_address" as const, newAddress: "Calle 12", recipientName: "Ana", notes: "Llamar al llegar" };
    const resolved = { ...open, status: "resolved", orderVersion: 3, resolution: data.resolution, resolutionNotes: data.notes };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json([pending, sibling]))
      .mockResolvedValueOnce(Response.json({ incident: open, order: { ...order, version: 2 } }))
      .mockResolvedValueOnce(Response.json({ incident: resolved, order: { ...order, version: 3, address: { street: data.newAddress } } }))
      .mockResolvedValueOnce(Response.json([resolved, { ...sibling, orderVersion: 3 }]));
    const localStorage = { getItem: vi.fn(), setItem: vi.fn() };
    vi.stubGlobal("window", { localStorage, setTimeout, clearTimeout });
    vi.stubGlobal("fetch", fetch);
    try {
      const loading = store.reload();
      expect(store.loading).toBe(true);
      expect(await loading).toBe(true);
      expect(store.byTracking(pending.trackingNumber)).toHaveLength(2);
      expect(store.byOrder(order.code)).toHaveLength(2);
      expect(store.pendingCount).toBe(1);
      expect((await store.openIncident(pending.id)).ok).toBe(true);
      expect(store.byId(sibling.id)?.orderVersion).toBe(2);
      expect(orders.byId(order.id)?.version).toBe(2);
      expect((await store.resolveIncident(pending.id, data)).ok).toBe(true);
      expect(orders.byId(order.id)?.address?.street).toBe(data.newAddress);
      expect(store.pendingCount).toBe(0);
      await store.reload();
      expect(store.byId(pending.id)?.resolutionNotes).toBe(data.notes);
      expect(fetch.mock.calls[1][0]).toContain("/operation/operator/incidents/attempt/open");
      expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ expectedVersion: 1 });
      expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ expectedVersion: 2, ...data });
      expect(localStorage.getItem).not.toHaveBeenCalled();
      expect(localStorage.setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports network errors and reloads orders and incidents on a conflicting resolution", async () => {
    const orders = new OrdersStore("conflict");
    const refresh = vi.spyOn(orders, "loadFromServer").mockResolvedValue();
    const incident = { id: "a", status: "open", orderVersion: 2 };
    const api = {
      list: vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([incident])
        .mockResolvedValueOnce([{ ...incident, status: "resolved", orderVersion: 3 }]),
      resolve: vi.fn().mockRejectedValue(new PedidosOperationApiError("validation", 409, "Conflict", {}, "stale-order")),
      open: vi.fn(), get: vi.fn(),
    };
    const store = new IncidentStore(api, orders, "America/Bogota");
    expect(await store.reload()).toBe(false);
    expect(store.error).toContain("conexión");
    await store.reload();
    expect(store.error).toBeNull();
    const result = await store.resolveIncident("a", { resolution: "tomorrow", recipientName: "Ana", notes: "Call on arrival" });
    expect(result.ok).toBe(false);
    expect(store.error).toContain("cambió");
    expect(refresh).toHaveBeenCalledOnce();
    expect(store.byId("a")?.status).toBe("resolved");
    expect(store.saving).toBe(false);
    expect(api.resolve).toHaveBeenCalledOnce();
  });

  it("CatalogStore starts empty, parses imports and cannot publish without a session", async () => {
    expect(CATALOG_CATEGORIES).toContain("Salud, belleza y cuidado personal");
    expect(CATALOG_CATEGORIES).toContain("Tecnología y electrodomésticos");
    expect(CATALOG_CATEGORIES.length).toBe(11);

    const template = generateCatalogCsvTemplate();
    const parsedCsv = parseCatalogBulkText(template);
    expect(parsedCsv.length).toBe(3);

    const parsedText = parseCatalogBulkText(
      "Audífonos Inalámbricos Pro - $120.000 - Tecnología y electrodomésticos - Cancelación activa",
    );
    expect(parsedText.length).toBe(1);
    expect(parsedText[0].price).toBe(120000);

    const catalog = new CatalogStore("new-business", "food");
    expect(catalog.products).toEqual([]);
    expect(catalog.hasPendingChanges).toBe(false);
    expect(await catalog.bulkImport("")).toBe(false);
    expect(await catalog.saveAndPublish()).toBe(false);
  });

  it("analyticsUtils computes KPIs, 100%-sum breakdowns, payment stats and 8-column CSV", async () => {
    const store = new OrdersStore(`test-ana-${Date.now()}`);
    const order1Res = await store.createOrder(
      {
        customerName: "Cliente 1",
        customerPhone: "+57 300 111 2233",
        modality: "delivery",
        items: [{ name: "Producto A", quantity: 1, unitPrice: 50000 }],
        shippingFee: 5000,
        paymentMethod: "transfer",
        paid: true,
        channel: "whatsapp",
      },
      "Operador",
    );
    expect(order1Res.ok).toBe(true);
    if (order1Res.ok) {
      for (const stage of ["confirmed", "preparing", "ready", "in_transit"] as const) {
        await store.moveOrder(order1Res.order.id, stage, "Operador");
      }
      expect((await store.deliverOrder(order1Res.order.id, "Operador")).ok).toBe(true);
    }
    await store.createOrder(
      {
        customerName: "Cliente 2",
        customerPhone: "+57 300 222 3344",
        modality: "pickup",
        items: [{ name: "Producto B", quantity: 2, unitPrice: 20000 }],
        paymentMethod: "cash",
        paid: false,
        channel: "operator",
      },
      "Operador",
    );

    const kpis = computeAnalyticsKPIs(store.orders);
    expect(kpis.totalOrders).toBe(2);
    expect(kpis.revenue).toBe(55000);

    const channels = computeChannelBreakdown(store.orders);
    expect(channels.reduce((sum, item) => sum + item.percentage, 0)).toBe(100);

    const modalities = computeModalityBreakdown(store.orders);
    expect(modalities.reduce((sum, item) => sum + item.percentage, 0)).toBe(100);

    const payment = computePaymentStatusStats(store.orders);
    expect(payment.paidPercent + payment.pendingPercent).toBe(100);

    const range = presetToRange("7d");
    expect(range.start).toBeTruthy();

    const csv = buildAnalyticsCsv(store.orders);
    expect(csv.startsWith("\uFEFFID Pedido,Cliente,Teléfono,Canal,Modalidad,Monto Total,Estado,Fecha")).toBe(true);
  });

  it("ConversationsStore starts empty with no orders, excludes closed/delivered orders from pipeline, tracks CRM stages, handoff and order notifications", async () => {
    const ordersStore = new OrdersStore(`test-conv-orders-${Date.now()}`);
    const convStore = conversationFixture(`test-conv-${Date.now()}`).store;
    expect(convStore.conversations).toEqual([]);

    const createdRes = await ordersStore.createOrder(
      {
        customerName: "Carlos Andrés Peña",
        customerPhone: "+57 300 912 4401",
        modality: "pickup",
        items: [{ name: "Combo Ejecutivo", quantity: 2, unitPrice: 25000 }],
        paymentMethod: "cash",
        paid: false,
      },
      "Carlos",
    );
    expect(createdRes.ok).toBe(true);
    if (!createdRes.ok) return;
    const firstOrder = createdRes.order;

    // Sending an order receipt creates a linked conversation thread
    await convStore.sendOrderReceiptToChat(firstOrder, `Resumen de tu pedido ${firstOrder.code}`);
    const linkedConv = convStore.byPhone(firstOrder.customerPhone);
    expect(linkedConv).toBeDefined();
    expect(phonesMatch(firstOrder.customerPhone, linkedConv!.contact.phone)).toBe(true);

    // Intention & pipeline derivation
    const intention = classifyIntention(linkedConv!, [firstOrder]);
    expect(["inquire", "buy", "track_order", "claim"]).toContain(intention);

    // Active new order enters the commercial pipeline and accepts manual override
    const openConv = { ...linkedConv!, status: "open" as const };
    const newOrder = { ...firstOrder, stage: "new" as const, paid: false, paymentMethod: "cash" as const };
    const autoStage = derivePipelineStage(openConv, [newOrder]);
    expect(autoStage).toBe("closing");
    if (autoStage) {
      await convStore.setPipelineStageOverride(openConv.id, "offer_sent", autoStage);
      expect(convStore.effectivePipelineStage(openConv, [newOrder])).toBe("offer_sent");
    }

    // Delivered-only or cancelled-only contacts leave the sales pipeline (return null)
    const deliveredOrder = { ...firstOrder, stage: "delivered" as const };
    expect(derivePipelineStage(openConv, [deliveredOrder])).toBeNull();
    expect(convStore.effectivePipelineStage(openConv, [deliveredOrder])).toBeNull();

    // CRM stages work independently from pipeline stages
    expect(["new", "in_conversation", "interested", "customer", "lost"]).toContain(
      deriveCrmStage(linkedConv!, [firstOrder]),
    );
    await convStore.setCrmStageOverride(linkedConv!.id, "customer");
    expect(convStore.isCrmManual(linkedConv!.id)).toBe(true);
    expect(convStore.effectiveCrmStage(linkedConv!, [firstOrder])).toBe("customer");
    await convStore.resetCrmStageOverride(linkedConv!.id);
    expect(convStore.isCrmManual(linkedConv!.id)).toBe(false);

    // Agent reply auto-takes over when in bot mode + internal notes stay private
    await convStore.returnToBot(linkedConv!.id);
    expect(convStore.byId(linkedConv!.id)?.attentionMode).toBe("bot");
    const sent = await convStore.sendAgentMessage(linkedConv!.id, "Hola, ya reviso tu pedido");
    expect(sent.ok).toBe(true);
    expect(convStore.byId(linkedConv!.id)?.attentionMode).toBe("human");

    const note = await convStore.addInternalNote(linkedConv!.id, "Cliente VIP verificar empaque");
    expect(note.ok).toBe(true);

    // Pedidos -> Conversaciones notification appends bot message with orderId
    const beforeCount = convStore.byId(linkedConv!.id)!.messages.length;
    await convStore.notifyOrderEvent(firstOrder, "in_transit");
    const updated = convStore.byId(linkedConv!.id)!;
    expect(updated.messages.length).toBe(beforeCount + 1);
    expect(updated.messages[updated.messages.length - 1].orderId).toBe(firstOrder.id);

    // Analytics summary
    const summary = computeConversationAnalytics(convStore.conversations, ordersStore.orders, "month");
    expect(summary.total).toBeGreaterThan(0);
    expect(summary.sentiment.positive + summary.sentiment.neutral + summary.sentiment.negative).toBe(summary.total);
  });

  it("generateLocalBotReply only offers enabled business payment methods and never leaks disabled banks or links (CV-09)", () => {
    const conv: Conversation = {
      id: "conv-cv09",
      businessId: "biz-cv09",
      version: 1,
      channel: "whatsapp",
      contact: { name: "Laura", phone: "+57 300 000 0000", avatarColor: "#0F766E" },
      status: "open",
      attentionMode: "bot",
      assignedOperatorId: null,
      assignedOperatorName: null,
      needsAttention: false,
      aiActive: true,
      unreadCount: 0,
      starred: false,
      createdAt: "2026-12-21T10:00:00.000Z",
      updatedAt: "2026-12-21T10:00:00.000Z",
      lastActivityAt: "2026-12-21T10:00:00.000Z",
      pipelineOverride: null,
      crmStageOverride: null,
      messages: [],
      events: [],
    };
    const forbidden = /(bancolombia|nequi|daviplata|tarjeta|link de pago|enlace de pago)/i;

    const faqReply = generateLocalBotReply(
      "¿Qué medios de pago aceptan?",
      conv,
      [],
      [],
      DEFAULT_CHANNEL_CONFIG,
      ["cash_on_delivery"],
    );
    expect(faqReply.text).toMatch(/efectivo contra entrega/i);
    expect(faqReply.text).not.toMatch(forbidden);

    const intentReply = generateLocalBotReply(
      "¿Puedo pagar con Nequi o enlace de pago?",
      conv,
      [],
      [],
      DEFAULT_CHANNEL_CONFIG,
      ["cash_on_delivery"],
    );
    expect(intentReply.text).toMatch(/efectivo contra entrega/i);
    expect(intentReply.text).not.toMatch(forbidden);

    const noMethodsReply = generateLocalBotReply(
      "¿Qué medios de pago aceptan?",
      conv,
      [],
      [],
      DEFAULT_CHANNEL_CONFIG,
      [],
    );
    expect(noMethodsReply.text).toMatch(/configuración de Pagos/i);
    expect(noMethodsReply.text).not.toMatch(forbidden);

    // Custom admin-edited payment template is preserved
    const customConfig = {
      ...DEFAULT_CHANNEL_CONFIG,
      templates: DEFAULT_CHANNEL_CONFIG.templates.map((t) =>
        t.key === "payment" ? { ...t, text: "Solo aceptamos pago en efectivo al mensajero." } : t,
      ),
    };
    const customReply = generateLocalBotReply(
      "¿Cómo puedo pagar?",
      conv,
      [],
      [],
      customConfig,
      ["cash_on_delivery"],
    );
    expect(customReply.text).toBe("Solo aceptamos pago en efectivo al mensajero.");
  });

  it("switches business profile end-to-end across CatalogStore, OrdersStore labels, WhatsApp copy and profile storage without losing orders", async () => {
    const bizId = `test-profile-switch-${Date.now()}`;

    // 1. Start on food profile
    writeActiveBusinessProfile(bizId, "food");
    expect(readActiveBusinessProfile(bizId)).toBe("food");

    const catalog = new CatalogStore(bizId, "food");
    const orders = new OrdersStore(bizId, "food");
    expect(catalog.profile).toBe("food");
    expect(catalog.products).toEqual([]);
    expect(orders.columns.find((c) => c.id === "preparing")?.label).toBe("En cocina");

    // Create a custom order and custom column before switching profiles
    await orders.addColumn("Control de calidad", "#6366F1");
    const createdRes = await orders.createOrder(
      {
        customerName: "Camila Ruiz",
        customerPhone: "+57 312 444 9988",
        modality: "delivery",
        items: [{ name: "Pizza BBQ Artesanal", quantity: 1, unitPrice: 32000 }],
        paymentMethod: "transfer",
        paid: true,
      },
      "Admin",
    );
    expect(createdRes.ok).toBe(true);
    if (!createdRes.ok) return;
    const createdOrder = createdRes.order;
    const totalOrdersBeforeSwitch = orders.orders.length;

    // 2. Switch to fashion profile -> empty catalog + fashion stage labels + historical orders preserved
    writeActiveBusinessProfile(bizId, "fashion");
    catalog.applyProfile("fashion");
    orders.applyProfileLabels("fashion");
    expect(readActiveBusinessProfile(bizId)).toBe("fashion");
    expect(catalog.profile).toBe("fashion");
    expect(catalog.products).toEqual([]);
    expect(orders.columns.find((c) => c.id === "preparing")?.label).toBe("Empacando pedido");
    expect(orders.columns.find((c) => c.id === "ready")?.label).toBe("Listo para despacho");
    expect(orders.columns.find((c) => c.id === "in_transit")?.label).toBe("Despachado");
    expect(orders.columns.some((c) => c.label === "Control de calidad")).toBe(true);
    expect(orders.orders.length).toBe(totalOrdersBeforeSwitch);
    expect(orders.byId(createdOrder.id)).toBeDefined();

    // Verify WhatsApp notification wording adapts to profile
    expect(
      formatOrderNotificationMessage("preparing", createdOrder, "Tienda Moda", "fashion"),
    ).toContain("empacando");
    expect(
      formatOrderNotificationMessage("preparing", createdOrder, "Bistro Oliva", "food"),
    ).toContain("cocina");

    // 3. Switch to services profile -> empty catalog + services stage labels + orders still intact
    writeActiveBusinessProfile(bizId, "services");
    catalog.applyProfile("services");
    orders.applyProfileLabels("services");
    expect(readActiveBusinessProfile(bizId)).toBe("services");
    expect(catalog.profile).toBe("services");
    expect(catalog.products).toEqual([]);
    expect(orders.columns.find((c) => c.id === "preparing")?.label).toBe("En atención");
    expect(orders.columns.find((c) => c.id === "ready")?.label).toBe("Por finalizar");
    expect(orders.columns.find((c) => c.id === "in_transit")?.label).toBe("En curso");
    expect(orders.orders.length).toBe(totalOrdersBeforeSwitch);
    expect(orders.byId(createdOrder.id)).toBeDefined();
    expect(getProfilePreset("services").storefront.ctaLabel).toBe("Solicitar servicio");
  });

  it("enforces section-level RBAC via canAccessPedidosSection for admin, confirmation, preparation, and dispatch roles", () => {
    const allSections = [
      "dashboard",
      "orders",
      "incidents",
      "carriers",
      "catalog",
      "conversations",
      "analytics",
      "operators",
    ] as const;

    // Admin has access to all 8 sections
    for (const section of allSections) {
      expect(canAccessPedidosSection(section, true, [])).toBe(true);
    }

    // Confirmation operator: dashboard, orders, incidents, conversations
    expect(
      allSections.filter((section) => canAccessPedidosSection(section, false, ["confirmation"])),
    ).toEqual(["dashboard", "orders", "incidents", "conversations"]);

    // Preparation operator: only dashboard and orders
    expect(
      allSections.filter((section) => canAccessPedidosSection(section, false, ["preparation"])),
    ).toEqual(["dashboard", "orders"]);

    // Dispatch operator: dashboard, orders, incidents, carriers
    expect(
      allSections.filter((section) => canAccessPedidosSection(section, false, ["dispatch"])),
    ).toEqual(["dashboard", "orders", "incidents", "carriers"]);
  });

  it("hydrates published policy in OrdersStore with all 7 canonical carriers + own courier, payment methods, cancellationLimit, and actorCanCollectCash", async () => {
    // 1. Canonical 7 Colombian carriers + propio match backend catalog 1:1
    expect(CARRIERS.map((c) => c.id)).toEqual([
      "propio",
      "servientrega",
      "coordinadora",
      "interrapidisimo",
      "envia",
      "tcc",
      "deprisa",
      "domina",
    ]);
    expect(carrierByName("InterRapidísimo")?.id).toBe("interrapidisimo");
    expect(carrierByName("Inter Rapidísimo")?.id).toBe("interrapidisimo");
    expect(carrierByName("Deprisa")?.id).toBe("deprisa");
    expect(carrierByName("Domina")?.id).toBe("domina");

    // 2. Hydrate from server with own courier + Deprisa (default) + Domina, restricted payment methods, and operator without cash permission
    const customPolicy = makePolicy({
      hasOwnCourier: true,
      carriers: [
        { id: "servientrega", name: "Servientrega", enabled: false, isDefault: false },
        { id: "coordinadora", name: "Coordinadora", enabled: false, isDefault: false },
        { id: "interrapidisimo", name: "Inter Rapidísimo", enabled: false, isDefault: false },
        { id: "envia", name: "Envía", enabled: false, isDefault: false },
        { id: "tcc", name: "TCC", enabled: false, isDefault: false },
        { id: "deprisa", name: "Deprisa", enabled: true, isDefault: true },
        { id: "domina", name: "Domina", enabled: true, isDefault: false },
      ],
      allowedOrderPaymentMethods: ["transfer", "card"],
      requirePrepaymentBeforePrep: true,
      cancellationLimit: "before_confirmation",
      outOfHoursPolicy: "reject",
      openNow: false,
    });

    const workspace = makeWorkspace([], [], [], {
      actor: {
        id: "op-1",
        name: "Operador Caja",
        email: "op@test.com",
        role: "operator",
        stages: ["confirmation"],
        canCollectCash: false,
      },
      policy: customPolicy,
    });
    const { api } = makeMockOperationApi(workspace);

    const store = new OrdersStore("biz-policy-1", "food", {
      role: "operator",
      getToken: () => "tok-op",
      api,
    });
    await store.loadFromServer();

    expect(store.actorCanCollectCash).toBe(false);
    expect(store.enabledCarriers.map((c) => c.id)).toEqual(["propio", "deprisa", "domina"]);
    expect(store.favoriteCarrier?.id).toBe("deprisa");
    expect(store.allowedPaymentMethods).toEqual(["transfer", "card"]);
    expect(store.requirePrepaymentBeforePrep).toBe(true);
    expect(store.cancellationLimit).toBe("before_confirmation");
    expect(store.outOfHoursPolicy).toBe("reject");
    expect(store.isBusinessOpen).toBe(false);

    // cancellationLimit === "before_confirmation": non-admin can only cancel "new", never "confirmed"/"in_transit"
    expect(store.canOperatorCancel({ stage: "new" }, false)).toBe(true);
    expect(store.canOperatorCancel({ stage: "confirmed" }, false)).toBe(false);
    expect(store.canOperatorCancel({ stage: "in_transit" }, false)).toBe(false);
    // Admin can cancel any non-terminal stage including in_transit
    expect(store.canOperatorCancel({ stage: "confirmed" }, true)).toBe(true);
    expect(store.canOperatorCancel({ stage: "in_transit" }, true)).toBe(true);
    expect(store.canOperatorCancel({ stage: "delivered" }, true)).toBe(false);

    // Policy with hasOwnCourier: false excludes propio and reflects canCollectCash: true
    api.getWorkspace.mockResolvedValueOnce(
      makeWorkspace([], [], [], {
        actor: {
          id: "op-1",
          name: "Operador Caja",
          email: "op@test.com",
          role: "operator",
          stages: ["confirmation", "dispatch"],
          canCollectCash: true,
        },
        policy: makePolicy({
          hasOwnCourier: false,
          carriers: [
            { id: "servientrega", name: "Servientrega", enabled: true, isDefault: true },
            { id: "coordinadora", name: "Coordinadora", enabled: false, isDefault: false },
            { id: "interrapidisimo", name: "Inter Rapidísimo", enabled: false, isDefault: false },
            { id: "envia", name: "Envía", enabled: false, isDefault: false },
            { id: "tcc", name: "TCC", enabled: false, isDefault: false },
            { id: "deprisa", name: "Deprisa", enabled: false, isDefault: false },
            { id: "domina", name: "Domina", enabled: false, isDefault: false },
          ],
          cancellationLimit: "never",
        }),
      }),
    );
    await store.loadFromServer();
    expect(store.actorCanCollectCash).toBe(true);
    expect(store.enabledCarriers.map((c) => c.id)).toEqual(["servientrega"]);
    expect(store.canOperatorCancel({ stage: "new" }, false)).toBe(false);
    expect(store.cancellationBlockReason({ stage: "new" }, false)).toContain("administrador");
  });

  it("ConversationsStore purges any legacy OpenRouter apiKey from localStorage on load and never re-persists it", async () => {
    const bizId = `test-sec-b02-${Date.now()}`;
    const configKey = `necto.pedidos.conversations.channelConfig.${bizId}`;
    const backing = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        backing.set(key, value);
      },
      removeItem: (key: string) => {
        backing.delete(key);
      },
    };
    const previousWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: fakeStorage };

    try {
      fakeStorage.setItem(
        configKey,
        JSON.stringify({
          modelName: "openai/gpt-4o-mini",
          apiKey: "sk-or-v1-legacy-secret-key",
          temperature: 0.7,
        }),
      );

      const { store, api } = conversationFixture(bizId);
      expect("apiKey" in store.channelConfig).toBe(false);
      expect(store.channelConfig.modelName).toBe(DEFAULT_CHANNEL_CONFIG.modelName);

      const cleanedRaw = fakeStorage.getItem(configKey) ?? "";
      expect(cleanedRaw).not.toContain("apiKey");
      expect(cleanedRaw).not.toContain("sk-or-v1-legacy-secret-key");

      // Attempted untyped patch with apiKey must also be stripped
      await store.updateChannelConfig({
        temperature: 0.5,
        ...({ apiKey: "sk-or-v1-should-not-persist" } as Record<string, unknown>),
      });
      expect(api.configure).toHaveBeenCalledWith({ temperature: 0.5 });
      const updatedRaw = fakeStorage.getItem(configKey) ?? "";
      expect(updatedRaw).not.toContain("apiKey");
      expect(updatedRaw).not.toContain("sk-or-v1-should-not-persist");
    } finally {
      if (previousWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = previousWindow;
      }
    }
  });
});


describe("manual order confirmation", () => {
  const input = {
    customerName: "Laura", customerPhone: "3001234567", modality: "pickup", paymentMethod: "cash",
    items: [{ name: "Coffee", quantity: 1, unitPrice: 15000.15 }],
  } as const;
  const lost = new PedidosOperationApiError("network", null, "Lost response");

  it.each([true, false])("recovers the original receipt across reloads without posting again (paid=%s)", async paid => {
    const memory = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
      removeItem: (key: string) => memory.delete(key),
    });
    try {
      const { api } = makeMockOperationApi();
      const open = (business = "shop", actorId = "admin") => new OrdersStore(business, undefined, {
        api, role: "admin", actorId, withToken: call => call("token"),
      });
      const store = open();
      const order = makeServerOrder({ paid });
      api.createOrder.mockRejectedValueOnce(lost).mockResolvedValueOnce(order);
      const draft = { ...input, items: [...input.items], paid };
      const first = store.createOrder(draft, "Test");
      expect((await store.createOrder(draft, "Test")).ok).toBe(false);
      expect((await first).ok).toBe(false);
      const key = api.createOrder.mock.calls[0][4];
      expect([...memory.values()]).toEqual([key]);
      expect(open("other").creationStatus).toBeNull();
      expect(open("shop", "other").creationStatus).toBeNull();
      const restored = open();
      await restored.loadFromServer();
      expect(restored.creationStatus).toBe("unknown");
      expect((await restored.createOrder(draft, "Test")).ok).toBe(false);
      api.verifyOrderCreation.mockRejectedValueOnce(lost).mockResolvedValueOnce(order);
      expect((await restored.verifyOrderCreation()).ok).toBe(false);
      expect(restored.creationStatus).toBe("unknown");
      expect(await restored.verifyOrderCreation()).toEqual({ ok: true, order });
      expect(api.verifyOrderCreation).toHaveBeenCalledWith("token", "shop", "admin", key);
      expect(api.createOrder).toHaveBeenCalledTimes(1);
      expect(memory.size).toBe(0);
      expect(restored.byId(order.id)?.code).toBe(order.code);
      await restored.createOrder(draft, "Test");
      expect(api.createOrder.mock.calls[1][4]).not.toBe(key);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("protects token refresh and delayed requests with one key even without session storage", async () => {
    const { api } = makeMockOperationApi();
    const store = new OrdersStore("retry", undefined, {
      api, role: "admin", withToken: call => call("first").catch(() => call("renewed")),
    });
    const draft = { ...input, items: [...input.items] };
    api.createOrder.mockRejectedValueOnce(lost)
      .mockRejectedValueOnce(new PedidosOperationApiError("server", 503, "Unavailable"))
      .mockResolvedValueOnce(makeServerOrder());
    await store.createOrder(draft, "Test");
    expect(store.creationStatus).toBe("unknown");
    api.verifyOrderCreation.mockResolvedValueOnce(null);
    await store.verifyOrderCreation();
    expect(store.creationStatus).toBe("retry");
    expect((await store.createOrder(draft, "Test")).ok).toBe(true);
    expect(api.createOrder.mock.calls).toHaveLength(3);
    expect(new Set(api.createOrder.mock.calls.map(call => call[4])).size).toBe(1);
    expect(store.creationStatus).toBeNull();
  });

  it("allows immediate correction of a definitive validation rejection", async () => {
    const { api } = makeMockOperationApi();
    const store = new OrdersStore("invalid", undefined, { api, role: "admin", withToken: call => call("token") });
    api.createOrder.mockRejectedValueOnce(new PedidosOperationApiError("validation", 400, "Invalid order"));
    await store.createOrder({ ...input, items: [...input.items] }, "Test");
    expect(store.creationStatus).toBeNull();
  });
});

describe("operator permission enforcement", () => {
  it("creates orders with large local placeholders while preserving supported image URLs", async () => {
    const { api } = makeMockOperationApi(makeWorkspace());
    api.createOrder.mockResolvedValue(makeServerOrder());
    const store = new OrdersStore("image-contract", undefined, { role: "admin", withToken: call => call("test"), api });
    await store.loadFromServer();
    const result = await store.createOrder({
      customerName: "Test", customerPhone: "+573001112233", modality: "pickup", paymentMethod: "cash",
      items: [
        { name: "Custom item", quantity: 1, unitPrice: 20000, image: `data:image/svg+xml,${"x".repeat(600)}` },
        { name: "Catalog item", quantity: 1, unitPrice: 20000, image: "https://example.test/product.jpg" },
      ],
    }, "Test");
    expect(result.ok).toBe(true);
    const payload = api.createOrder.mock.calls[0][3];
    expect(payload.items[0]).not.toHaveProperty("image");
    expect(payload.items[1].image).toBe("https://example.test/product.jpg");
    store.clear();
  });

  it.each(["confirmation", "preparation", "dispatch"] as const)("matches server access for %s without granting cash implicitly", async (stage) => {
    const order = makeServerOrder({ scheduledFor: "2099-01-01T12:00:00.000Z" });
    const actor = { name: "Test", email: "op@example.test", role: "operator" as const, stages: [stage], canCollectCash: false };
    const api = {
      getWorkspace: vi.fn().mockResolvedValue(makeWorkspace([order], [], [], { actor })),
      createOrder: vi.fn().mockResolvedValue(order),
      updateLogistics: vi.fn().mockResolvedValue(order),
      scheduleOrder: vi.fn().mockResolvedValue(order),
      cancelOrder: vi.fn().mockResolvedValue(order),
      upsertAddress: vi.fn().mockResolvedValue(null),
    };
    const store = new OrdersStore(`permission-${stage}`, undefined, { role: "operator", withToken: call => call("test"), api: api as unknown as PedidosOperationApi });
    await store.loadFromServer();
    const permissions = getOrderPermissions(false, [stage]);
    expect(permissions.canCreateOrder).toBe(stage === "confirmation");
    expect(permissions.canSchedule).toBe(stage === "confirmation");
    expect(permissions.canCancel).toBe(stage === "confirmation");
    expect(permissions.canOpenChat).toBe(stage === "confirmation");
    expect(permissions.canReportIncident).toBe(stage === "dispatch");
    expect(permissions.canEditLogistics).toBe(stage === "dispatch");
    expect(permissions.canCollectCash).toBe(false);
    const input = { customerName: "Test", customerPhone: "+573001112233", items: [{ name: "Test item", quantity: 1, unitPrice: 20000 }], modality: "pickup" as const, paymentMethod: "cash" as const };
    expect((await store.createOrder({ ...input, paid: true }, "Test")).ok).toBe(false);
    expect(api.createOrder).not.toHaveBeenCalled();
    expect((await store.createOrder(input, "Test")).ok).toBe(stage === "confirmation");
    expect((await store.scheduleOrder(order.id, "2099-02-01T12:00:00.000Z", "Test")).ok).toBe(stage === "confirmation");
    expect((await store.activateScheduledOrder(order.id, "Test")).ok).toBe(stage === "confirmation");
    expect((await store.updateCarrierAndTracking(order.id, "Servientrega", "TEST", "Test")).ok).toBe(stage === "dispatch");
    await store.saveCustomerAddress(input.customerPhone, input.customerName, { street: "Test street" });
    expect(api.upsertAddress).toHaveBeenCalledTimes(stage === "preparation" ? 0 : 1);
    if (stage !== "confirmation") {
      expect(api.createOrder).not.toHaveBeenCalled();
      expect(api.scheduleOrder).not.toHaveBeenCalled();
      expect((await store.cancelOrder(order.id, "Test reason", "Test")).ok).toBe(false);
      expect(api.cancelOrder).not.toHaveBeenCalled();
    }
    expect(store.canOperatorCancel(order, false)).toBe(stage === "confirmation");
    expect(store.canOperatorCancel({ stage: "in_transit" }, false)).toBe(false);
    expect(store.canOperatorCancel({ stage: "in_transit" }, true)).toBe(true);
    store.clear();
  });

  it("allows cash creation only after a live cash grant and honors revocation", async () => {
    const actor = { name: "Test", email: "op@example.test", role: "operator" as const, stages: ["confirmation" as const], canCollectCash: true };
    const api = { getWorkspace: vi.fn().mockImplementation(async () => makeWorkspace([], [], [], { actor })), createOrder: vi.fn().mockResolvedValue(makeServerOrder({ paid: true })) };
    const store = new OrdersStore("cash-grant", undefined, { role: "operator", withToken: call => call("test"), api: api as unknown as PedidosOperationApi });
    await store.loadFromServer();
    const input = { customerName: "Test", customerPhone: "+573001112233", items: [{ name: "Test item", quantity: 1, unitPrice: 20000 }], modality: "pickup" as const, paymentMethod: "cash" as const, paid: true };
    expect((await store.createOrder(input, "Test")).ok).toBe(true);
    api.createOrder.mockClear();
    actor.canCollectCash = false;
    await store.loadFromServer();
    expect((await store.createOrder(input, "Test")).ok).toBe(false);
    expect(api.createOrder).not.toHaveBeenCalled();
  });
});
