import { useMemo, useSyncExternalStore } from "react";
import { adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import { cloudReplyId, type WhatsAppCloudTest } from "./whatsapp";

interface Snapshot {
  data: WhatsAppCloudTest | null;
  pending: "refresh" | "reply" | null;
  error: string | null;
}

const initial: Snapshot = { data: null, pending: null, error: null };

export function createCloudTestStore(businessId: string) {
  const listeners = new Set<() => void>();
  let state = initial;
  let active: symbol | null = null;

  function publish(next: Snapshot) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  async function request(id?: string) {
    if (active || !listeners.size || (id !== undefined && id !== cloudReplyId(state.data))) return;
    const operation = Symbol();
    active = operation;
    publish({ data: state.data, pending: id === undefined ? "refresh" : "reply", error: null });
    try {
      const data = await adminAccessStore.withToken((token) => {
        if (active !== operation) throw new Error("Inactive WhatsApp test view");
        return businessSetupApi.whatsAppCloudTest(token, businessId, id);
      });
      if (active !== operation) return;
      active = null;
      publish({ data, pending: null, error: null });
    } catch {
      if (active !== operation) return;
      active = null;
      // A lost response may hide a successful send. Require a fresh read before offering another reply.
      const error = id === undefined
        ? "No pudimos consultar el estado de WhatsApp. Pulsa Actualizar para volver a intentarlo."
        : "No pudimos confirmar el envío. Pulsa Actualizar para consultar su estado.";
      publish({ data: null, pending: null, error });
    }
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) void request();
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        active = null;
        state = initial;
      }
    };
  }

  return { subscribe, getSnapshot: () => state, refresh: () => request(), reply: (id: string) => request(id) };
}

export function useWhatsAppCloudTest(businessId: string) {
  const store = useMemo(() => createCloudTestStore(businessId), [businessId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, refresh: store.refresh, reply: store.reply };
}
