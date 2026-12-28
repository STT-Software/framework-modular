import { useMemo, useSyncExternalStore } from "react";
import { adminAccessStore } from "@/modules/business-access";
import { businessSetupApi } from "../api/businessSetupApi";
import {
  canChangeMenu, previewLimit, previewTextLimit, type MenuPreview, type PreviewMessage, type WelcomeMenu,
} from "./menu";

export interface PreviewStep {
  message: PreviewMessage;
  label: string;
  result: MenuPreview;
}

interface Snapshot {
  menu: WelcomeMenu | null;
  busy: "read" | "write" | null;
  error: string | null;
  steps: PreviewStep[] | null;
  testing: boolean;
  previewError: string | null;
}

const initial: Snapshot = { menu: null, busy: null, error: null, steps: null, testing: false, previewError: null };

export function createWelcomeMenuStore(businessId: string) {
  let state = initial;
  let request: symbol | null = null;
  let preview: symbol | null = null;
  const listeners = new Set<() => void>();

  function publish(update: Partial<Snapshot>) {
    state = { ...state, ...update };
    listeners.forEach((notify) => notify());
  }

  async function settings(enabled?: boolean) {
    if (request || !listeners.size) return;
    if (enabled !== undefined && (!state.menu || !canChangeMenu(state.menu) || enabled === state.menu.enabled)) return;
    const id = Symbol();
    request = id;
    publish({ busy: enabled === undefined ? "read" : "write", error: null });
    try {
      const menu = await adminAccessStore.withToken((token) => {
        if (request !== id) throw new Error("Inactive WhatsApp menu");
        return businessSetupApi.welcomeMenu(token, businessId, enabled);
      });
      if (request !== id) return;
      request = null;
      publish({ menu, busy: null });
    } catch {
      if (request !== id) return;
      request = preview = null;
      const error = enabled === undefined
        ? "No pudimos consultar el menú de bienvenida."
        : "No pudimos confirmar el cambio. Vuelve a consultar el menú antes de intentarlo de nuevo.";
      publish({ ...initial, error });
    }
  }

  function resetPreview(open: boolean) {
    if (!listeners.size || !state.menu) return;
    preview = null;
    publish({ steps: open ? [] : null, testing: false, previewError: null });
  }

  async function tryMessage(input: PreviewMessage): Promise<boolean> {
    const { steps } = state;
    if (!listeners.size || preview || !steps || steps.length >= previewLimit) return false;
    let message: PreviewMessage;
    let label: string;
    if ("text" in input) {
      if (!input.text.trim() || input.text.length > previewTextLimit) return false;
      label = input.text.trim();
      message = { text: label };
    } else {
      const button = steps.at(-1)?.result.buttons.find((option) => option.id === input.choice);
      if (!button) return false;
      label = button.title;
      message = { choice: button.id };
    }
    const id = Symbol();
    preview = id;
    publish({ testing: true, previewError: null });
    try {
      const result = await adminAccessStore.withToken((token) => {
        if (preview !== id) throw new Error("Inactive WhatsApp menu preview");
        return businessSetupApi.previewMenu(token, businessId, [...steps.map((step) => step.message), message]);
      });
      if (preview !== id) return false;
      preview = null;
      publish({ steps: [...steps, { message, label, result }], testing: false });
      return true;
    } catch {
      if (preview !== id) return false;
      preview = null;
      publish({ testing: false, previewError: "No pudimos probar este mensaje. Inténtalo de nuevo." });
      return false;
    }
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) void settings();
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        request = preview = null;
        state = initial;
      }
    };
  }

  return { subscribe, getSnapshot: () => state, settings, resetPreview, tryMessage };
}

export function useWelcomeMenu(businessId: string) {
  const store = useMemo(() => createWelcomeMenuStore(businessId), [businessId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, settings: store.settings, resetPreview: store.resetPreview, tryMessage: store.tryMessage };
}
