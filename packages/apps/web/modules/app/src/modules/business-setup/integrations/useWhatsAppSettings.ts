import { useMemo, useSyncExternalStore } from "react";
import { AccessError, accessErrorMessage, adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import { validateTemplateText, type WhatsAppAction, type WhatsAppSettings } from "./whatsapp";

interface Snapshot {
  settings: WhatsAppSettings | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initial: Snapshot = { settings: null, loading: true, saving: false, error: null };

function failure(error: unknown, previous: WhatsAppSettings | null): Snapshot {
  const status = error instanceof AccessError ? error.status : null;
  const rejected = status === 400 || status === 429;
  let message = accessErrorMessage(error);
  if (status === 409) {
    message = "La configuración cambió. Vuelve a cargarla para revisar los últimos cambios.";
  } else if (previous && (!status || status >= 500)) {
    message = "No pudimos confirmar el cambio. Vuelve a cargar la configuración y revisa el historial antes de repetirlo.";
  }
  // A failed write may already have been applied. Only a fresh GET can resolve that uncertainty.
  return { settings: rejected ? previous : null, loading: false, saving: false, error: message };
}

/** One in-memory snapshot per mounted business. Never persist a line or a draft in browser storage. */
export function createWhatsAppSettingsStore(businessId: string) {
  let state = initial;
  let pending: symbol | null = null;
  const listeners = new Set<() => void>();

  function publish(next: Snapshot) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  async function request(input?: WhatsAppAction): Promise<boolean> {
    if (pending || !listeners.size) return false;
    const previous = input ? state.settings : null;
    if (input && !previous?.demoAvailable) return false;
    if (input?.action === "save-event") {
      const error = validateTemplateText(input.text);
      if (error) {
        publish({ ...state, error });
        return false;
      }
      input = { ...input, text: input.text.trim() };
    }
    const command = input && previous ? { ...input, version: previous.version } : undefined;
    const id = Symbol();
    pending = id;
    publish({ settings: previous, loading: !command, saving: !!command, error: null });
    try {
      const settings = await adminAccessStore.withToken((token) => {
        // The session may have refreshed since the view closed.
        if (pending !== id) throw new Error("Inactive WhatsApp settings view");
        return businessSetupApi.whatsAppSettings(token, businessId, command);
      });
      if (pending !== id) return false;
      pending = null;
      publish({ settings, loading: false, saving: false, error: null });
      return true;
    } catch (error) {
      if (pending !== id) return false;
      pending = null;
      publish(failure(error, previous));
      return false;
    }
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) void request();
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        pending = null;
        state = initial;
      }
    };
  }

  return {
    subscribe,
    getSnapshot: () => state,
    reload: () => { void request(); },
    execute: (input: WhatsAppAction) => request(input),
  };
}

export function useWhatsAppSettings(businessId: string) {
  const store = useMemo(() => createWhatsAppSettingsStore(businessId), [businessId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, reload: store.reload, execute: store.execute };
}
