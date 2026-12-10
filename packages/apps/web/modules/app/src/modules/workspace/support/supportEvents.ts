export const SUPPORT_WIDGET_EVENT = "necto:open-support-widget";

export type SupportWidgetTab = "home" | "chat";
export type AssistantPanelView = "chat" | "history";
export type AssistantPanelAction = "voice" | "attach";

export interface OpenSupportWidgetOptions {
  question?: string;
  view?: AssistantPanelView;
  action?: AssistantPanelAction;
}

export interface OpenSupportWidgetEventDetail extends OpenSupportWidgetOptions {
  tab?: SupportWidgetTab;
}

/** Opens the support surface provided by the current shell. */
export function openSupportWidget(
  tab: SupportWidgetTab = "home",
  options?: OpenSupportWidgetOptions,
): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<OpenSupportWidgetEventDetail>(SUPPORT_WIDGET_EVENT, {
        detail: {
          tab,
          question: options?.question,
          view: options?.view,
          action: options?.action,
        },
      }),
    );
  }
}
