import { makeAutoObservable, runInAction } from "mobx";
import { type incidentsApi, PedidosOperationApiError } from "../../api/pedidosOperationApi";
import { canResolve, validateResolution, type Incident, type ResolutionInput } from "../domain/incidentDomain";
import type { OrdersStore } from "./OrdersStore";

type Result = { ok: true; value: Incident } | { ok: false; error: string };

function message(error: unknown): string {
  if (error instanceof PedidosOperationApiError) {
    if (error.status === 403) return "No tienes permiso para gestionar novedades.";
    if (error.status === 404) return "No se encontró la novedad.";
    if (error.status === 400) return "Revisa los datos de la solución y vuelve a intentarlo.";
    if (error.status === 409) return "El pedido cambió. Revisa los datos actualizados antes de volver a intentarlo.";
  }
  return "No se pudo consultar o guardar la novedad. Comprueba tu conexión y actualiza la bandeja.";
}

export class IncidentStore {
  incidents: Incident[] = [];
  loading = false;
  loaded = false;
  saving = false;
  error: string | null = null;
  private requestId = 0;

  constructor(
    private readonly api: ReturnType<typeof incidentsApi>,
    private readonly orders: OrdersStore,
    readonly timezone: string,
  ) {
    makeAutoObservable<IncidentStore, "api" | "orders" | "requestId">(this, {
      api: false, orders: false, requestId: false,
    });
  }

  async reload(): Promise<boolean> {
    const request = ++this.requestId;
    this.loading = true;
    this.error = null;
    try {
      const incidents = await this.api.list();
      if (request !== this.requestId) return false;
      runInAction(() => {
        this.incidents = incidents;
        this.loaded = true;
      });
      return true;
    } catch (error) {
      if (request === this.requestId) runInAction(() => {
        this.error = message(error);
        if (error instanceof PedidosOperationApiError && [401, 403, 404].includes(error.status ?? 0)) {
          this.incidents = [];
          this.loaded = false;
        }
      });
      return false;
    } finally {
      if (request === this.requestId) runInAction(() => { this.loading = false; });
    }
  }

  get pendingCount(): number {
    return this.incidents.filter((incident) =>
      ["pending", "open", "rejected"].includes(incident.status),
    ).length;
  }

  byId(id: string): Incident | undefined {
    return this.incidents.find((n) => n.id === id);
  }

  byOrder(orderNumber: string): Incident[] {
    const needle = orderNumber.trim().toLowerCase();
    return this.incidents.filter(
      (n) => n.orderNumber.trim().toLowerCase() === needle,
    );
  }

  byTracking(trackingNumber: string): Incident[] {
    const needle = trackingNumber.trim().toLowerCase();
    if (!needle) return [];
    return this.incidents
      .filter((n) => n.trackingNumber.trim().toLowerCase() === needle)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async openIncident(id: string): Promise<Result> {
    const incident = this.byId(id);
    if (!incident) return { ok: false, error: "No se encontró la novedad." };
    if (incident.status !== "pending") return { ok: true, value: incident };
    return this.change(incident);
  }

  async resolveIncident(id: string, data: ResolutionInput): Promise<Result> {
    const incident = this.byId(id);
    if (!incident || !canResolve(incident)) return { ok: false, error: "Esta novedad ya no admite cambios." };
    const errors = validateResolution(data, new Date(), this.timezone);
    if (errors.length) return { ok: false, error: errors.join(" ") };
    return this.change(incident, data);
  }

  private async change(current: Incident, data?: ResolutionInput): Promise<Result> {
    if (this.saving || this.loading) return { ok: false, error: "Espera a que termine la actualización." };
    this.saving = true;
    this.error = null;
    try {
      const { incident, order } = data
        ? await this.api.resolve(current.id, current.orderVersion, data)
        : await this.api.open(current.id, current.orderVersion);
      runInAction(() => {
        this.orders.syncIncidentOrder(order);
        this.incidents = this.incidents.map(item => {
          if (item.id === incident.id) return incident;
          return item.orderId === order.id ? { ...item, orderVersion: order.version } : item;
        });
      });
      return { ok: true, value: incident };
    } catch (error) {
      const reason = message(error);
      if (error instanceof PedidosOperationApiError && [403, 404, 409].includes(error.status ?? 0)) {
        await Promise.all([this.reload(), this.orders.loadFromServer()]);
      }
      runInAction(() => { this.error ??= reason; });
      return { ok: false, error: this.error ?? reason };
    } finally {
      runInAction(() => { this.saving = false; });
    }
  }
}
