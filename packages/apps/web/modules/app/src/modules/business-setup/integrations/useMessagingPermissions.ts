import { useMemo, useSyncExternalStore } from "react";
import { AccessError, adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import { canRevoke, type MessagingPermissions, type Revocation } from "./permissions";
import { replyModuleNames } from "./whatsapp";

interface Snapshot {
  result: MessagingPermissions | null;
  busy: "lookup" | "revoke" | null;
  confirmation: Revocation | null;
  error: string | null;
  notice: string | null;
}

const initial: Snapshot = { result: null, busy: null, confirmation: null, error: null, notice: null };
export const validInternationalPhone = (value: string) => /^\+[1-9]\d{6,14}$/.test(value.trim());

export function createMessagingPermissionsStore(businessId: string) {
  const listeners = new Set<() => void>();
  let state = initial;
  let active: symbol | null = null;
  // Only the current lookup may supply a phone for a subsequent confirmation.
  let selectedPhone = "";

  function publish(next: Snapshot) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  function clear() {
    active = null;
    selectedPhone = "";
    publish(initial);
  }

  async function request(phone: string, purpose?: Revocation) {
    if (!listeners.size || active || !validInternationalPhone(phone)) return;
    const operation = Symbol();
    active = operation;
    publish({ ...state, busy: purpose ? "revoke" : "lookup", notice: null, error: null });
    try {
      const result = await adminAccessStore.withToken((token) => {
        if (active !== operation) throw new Error("Inactive WhatsApp permissions view");
        return businessSetupApi.messagingPermissions(token, businessId, phone, purpose);
      });
      if (active !== operation) return;
      active = null;
      selectedPhone = result.blocked ? "" : phone;
      const notice = !purpose ? null : purpose === "all" ? "Baja total registrada." : `Permiso de ${replyModuleNames[purpose]} revocado.`;
      publish({ ...initial, result, notice });
    } catch (error) {
      if (active !== operation) return;
      active = null;
      selectedPhone = "";
      const status = error instanceof AccessError ? error.status : null;
      const message = status === 401 || status === 403 ? "Vuelve a iniciar sesión como administrador del negocio."
        : purpose ? "No pudimos confirmar el cambio. Consulta de nuevo los permisos antes de repetirlo."
        : status === 400 ? "Revisa el número y el código de país."
        : "No pudimos consultar los permisos. Inténtalo de nuevo.";
      publish({ ...initial, error: message });
    }
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
      if (!listeners.size) clear();
    };
  }

  return {
    subscribe, getSnapshot: () => state, clear,
    lookup: (phone: string) => { if (!state.result) return request(phone.trim()); },
    review(purpose: Revocation | null) {
      if (active || (purpose && !canRevoke(state.result, purpose))) return;
      publish({ ...state, confirmation: purpose, notice: null });
    },
    confirm() {
      const purpose = state.confirmation;
      if (purpose && canRevoke(state.result, purpose)) return request(selectedPhone, purpose);
    },
  };
}

export function useMessagingPermissions(businessId: string) {
  const store = useMemo(() => createMessagingPermissionsStore(businessId), [businessId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, lookup: store.lookup, review: store.review, confirm: store.confirm, clear: store.clear };
}
