import { useMemo, useSyncExternalStore } from "react";
import { AccessError, adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import { replyModuleNames, type PendingReplies, type ReplyModule } from "./whatsapp";

interface Snapshot {
  data: PendingReplies | null;
  busy: "refresh" | "assign" | "close" | null;
  notice: string | null;
  error: string | null;
}

const initial: Snapshot = { data: null, busy: null, notice: null, error: null };
type Resolution = { action: "assign"; id: string; module: ReplyModule } | { action: "close"; id: string };

export function createPendingRepliesStore(businessId: string) {
  const listeners = new Set<() => void>();
  let state = initial;
  let active: symbol | null = null;

  function publish(next: Snapshot) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  async function request(command?: Resolution) {
    if (active || !listeners.size) return;
    const { data } = state;
    const item = command && data?.items.find((entry) => entry.id === command.id);
    if (command && (!data?.connected || !item ||
      (command.action === "assign" ? !data.modules.includes(command.module) : !item.advisor))) return;

    const operation = Symbol();
    active = operation;
    publish({ ...initial, data, busy: command?.action ?? "refresh" });
    // A session renewal may finish after this business has been closed or replaced.
    const authorized = <T,>(call: (token: string) => Promise<T>) => adminAccessStore.withToken((token) => {
      if (active !== operation) throw new Error("Inactive WhatsApp replies view");
      return call(token);
    });

    let notice: string | null = null;
    let conflict = false;
    if (command) {
      try {
        if (command.action === "assign") {
          await authorized((token) => businessSetupApi.assignReply(token, businessId, command.id, command.module));
          notice = `${item?.advisor ? "Conversación" : "Respuesta"} asignada a ${replyModuleNames[command.module]}.`;
        } else {
          await authorized((token) => businessSetupApi.closeConversation(token, businessId, command.id));
          notice = "Conversación cerrada.";
        }
      } catch (error) {
        if (active !== operation) return;
        if (!(error instanceof AccessError) || error.status !== 409) {
          active = null;
          const action = command.action === "assign" ? "la asignación" : "el cierre";
          publish({ ...initial, error: `No pudimos confirmar ${action}. Actualiza las respuestas antes de continuar.` });
          return;
        }
        conflict = true;
      }
      if (active !== operation) return;
    }

    // Re-read after both success and conflict. A retry here must never repeat the command.
    try {
      const updated = await authorized((token) => businessSetupApi.pendingReplies(token, businessId));
      if (active !== operation) return;
      active = null;
      publish({
        ...initial, data: updated, notice,
        error: conflict ? "La conversación cambió, ya se asignó o se cerró. Revisa la lista actualizada." : null,
      });
    } catch {
      if (active !== operation) return;
      active = null;
      const error = conflict
        ? "La respuesta cambió y no pudimos actualizar la lista. Vuelve a consultar las respuestas."
        : "No pudimos cargar las respuestas de WhatsApp. Vuelve a intentarlo.";
      publish({ ...initial, notice, error });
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

  return {
    subscribe, getSnapshot: () => state, refresh: () => request(),
    assign: (id: string, module: ReplyModule) => request({ action: "assign", id, module }),
    closeConversation: (id: string) => request({ action: "close", id }),
  };
}

export function usePendingReplies(businessId: string) {
  const store = useMemo(() => createPendingRepliesStore(businessId), [businessId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, refresh: store.refresh, assign: store.assign, closeConversation: store.closeConversation };
}
