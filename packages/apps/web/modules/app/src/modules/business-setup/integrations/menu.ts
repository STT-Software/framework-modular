import type { ReplyModule } from "./whatsapp";

export const previewLimit = 20;
export const previewTextLimit = 300;

type MenuChoice = ReplyModule | "advisor";
interface MenuButton { id: MenuChoice; title: string }

export interface WelcomeMenu {
  enabled: boolean;
  available: boolean;
  modules: ReplyModule[];
  greeting: string;
  buttons: MenuButton[];
}

export type PreviewMessage = { text: string } | { choice: MenuChoice };
export const previewStates = {
  idle: "Sin iniciar",
  menu: "Menú de bienvenida",
  turnos: "Turnos",
  pedidos: "Pedidos",
  advisor: "Asesor solicitado",
  closed: "Conversación finalizada",
  "opted-out": "Baja de mensajes",
};

export const cloudMenuLabels = {
  menu: previewStates.menu,
  turnos: "Asignado a Turnos",
  pedidos: "Asignado a Pedidos",
  advisor: previewStates.advisor,
  closed: previewStates.closed,
  "opted-out": previewStates["opted-out"],
} satisfies Record<Exclude<keyof typeof previewStates, "idle">, string>;

export interface MenuPreview {
  state: keyof typeof previewStates;
  reply: string | null;
  buttons: MenuButton[];
}

function validButtons(buttons: MenuButton[]): boolean {
  return Array.isArray(buttons) && buttons.every((button) =>
    (button?.id === "turnos" || button?.id === "pedidos" || button?.id === "advisor") &&
    typeof button.title === "string" && !!button.title.trim()) &&
    new Set(buttons.map((button) => button.id)).size === buttons.length;
}

export function isWelcomeMenu(value: unknown): value is WelcomeMenu {
  const data = value as WelcomeMenu | null;
  return typeof data?.enabled === "boolean" && typeof data.available === "boolean" &&
    Array.isArray(data.modules) && data.modules.every((module) => module === "turnos" || module === "pedidos") &&
    typeof data.greeting === "string" && validButtons(data.buttons);
}

export function isMenuPreview(value: unknown): value is MenuPreview {
  const data = value as MenuPreview | null;
  return typeof data?.state === "string" && Object.hasOwn(previewStates, data.state) &&
    (data.reply === null || typeof data.reply === "string") && validButtons(data.buttons);
}

export function canChangeMenu(menu: WelcomeMenu): boolean {
  return menu.enabled || (menu.available && menu.modules.length > 0);
}
