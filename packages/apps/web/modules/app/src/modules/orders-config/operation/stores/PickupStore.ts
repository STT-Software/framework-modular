import { makeAutoObservable, runInAction } from "mobx";
import { AccessError } from "@/modules/business-access/public";
import { makeIdempotencyKey, PedidosOperationApiError, pickupsApi, type PedidosOperationSession } from "../../api/pedidosOperationApi";
import {
  validateSchedule,
  validatePickup,
  type RecurringPickup,
  type RecurringPickupInput,
  type PickupInput,
  type PickupStatus,
  type Pickup,
} from "../domain/pickupDomain";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

interface PickupServerContext extends PedidosOperationSession {
  api?: typeof pickupsApi;
}

function errorMessage(error: unknown): string {
  if (error instanceof AccessError) {
    if (error.status === 401 || error.kind === "session-expired") return "Tu sesión expiró. Vuelve a iniciar sesión.";
    if (error.status === 403) return "Necesitas acceso a Despacho para gestionar recolecciones.";
    if (error.status === 404) return "El registro ya no está disponible. Actualiza las recolecciones.";
    if (error.status === 400) return "Revisa los datos de la recolección, la fecha y el horario.";
    if (error.status === 409) {
      return error instanceof PedidosOperationApiError && error.code === "idempotency-key-reused"
        ? "Ya se procesó esta solicitud con otros datos. Actualiza las recolecciones."
        : "El cambio de estado ya no es válido. Actualiza las recolecciones y revisa el estado actual.";
    }
    if (error.kind === "network" || error.kind === "timeout") return "No pudimos conectar con Pedidos. Inténtalo de nuevo.";
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return "No pudimos completar la operación de recolecciones. Inténtalo de nuevo.";
}

export class PickupStore {
  pickups: Pickup[] = [];
  schedules: RecurringPickup[] = [];
  loading = false;
  saving = false;
  loaded = false;
  error: string | null = null;

  private pendingCreate?: { payload: string; key: string };

  constructor(private readonly businessId: string, private readonly serverContext: PickupServerContext) {
    makeAutoObservable<PickupStore, "businessId" | "serverContext" | "pendingCreate">(this, {
      businessId: false,
      serverContext: false,
      pendingCreate: false,
    });
  }

  private get api() {
    return this.serverContext.api ?? pickupsApi;
  }

  async load(): Promise<boolean> {
    if (this.loading || this.saving) return false;
    this.loading = true;
    this.error = null;
    try {
      const data = await this.serverContext.withToken(token =>
        this.api.list(token, this.businessId, this.serverContext.role),
      );
      runInAction(() => {
        this.pickups = data.pickups;
        this.schedules = data.schedules;
        this.loaded = true;
      });
      return true;
    } catch (error) {
      runInAction(() => {
        this.pickups = [];
        this.schedules = [];
        this.loaded = false;
        this.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => { this.loading = false; });
    }
  }

  private async save<T>(request: (token: string) => Promise<T>, apply: (value: T) => void): Promise<Result<T>> {
    if (this.loading || this.saving) return { ok: false, error: "Hay una operación en curso." };
    this.saving = true;
    this.error = null;
    try {
      const value = await this.serverContext.withToken(request);
      runInAction(() => apply(value));
      return { ok: true, value };
    } catch (error) {
      const message = errorMessage(error);
      runInAction(() => { this.error = message; });
      return { ok: false, error: message };
    } finally {
      runInAction(() => { this.saving = false; });
    }
  }

  async create(data: PickupInput): Promise<Result<Pickup>> {
    const errors = validatePickup(data);
    if (errors.length) return { ok: false, error: errors.join(" ") };
    return this.save(token => {
      // Keep the same key for token refreshes and retries after an ambiguous network failure.
      const payload = JSON.stringify(data);
      if (this.pendingCreate?.payload !== payload) {
        this.pendingCreate = { payload, key: makeIdempotencyKey("pickup") };
      }
      return this.api.create(token, this.businessId, this.serverContext.role, data, this.pendingCreate.key);
    }, pickup => {
      this.pendingCreate = undefined;
      if (!this.pickups.some(item => item.id === pickup.id)) this.pickups.unshift(pickup);
    });
  }

  updateStatus(id: string, status: PickupStatus, note?: string): Promise<Result<Pickup>> {
    const trimmed = note?.trim();
    return this.save(
      token => this.api.updateStatus(token, this.businessId, this.serverContext.role, id, {
        status, ...(trimmed ? { note: trimmed } : {}),
      }),
      updated => {
        this.pickups = this.pickups.map(pickup => pickup.id === updated.id ? updated : pickup);
      },
    );
  }

  private applySchedule(schedule: RecurringPickup) {
    const index = this.schedules.findIndex(item => item.id === schedule.id);
    if (index < 0) this.schedules.unshift(schedule);
    else this.schedules[index] = schedule;
  }

  async saveSchedule(data: RecurringPickupInput, id?: string): Promise<Result<RecurringPickup>> {
    const errors = validateSchedule(data);
    if (errors.length) return { ok: false, error: errors.join(" ") };
    return this.save(
      token => this.api.saveSchedule(token, this.businessId, this.serverContext.role, data, id),
      schedule => this.applySchedule(schedule),
    );
  }

  async toggleActive(id: string): Promise<Result<RecurringPickup>> {
    const current = this.schedules.find(item => item.id === id);
    if (!current) return { ok: false, error: "La programación ya no está disponible." };
    return this.save(
      token => this.api.setActive(token, this.businessId, this.serverContext.role, id, !current.enabled),
      schedule => this.applySchedule(schedule),
    );
  }
}
