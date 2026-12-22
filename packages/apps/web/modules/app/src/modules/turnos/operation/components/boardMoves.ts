import { BOARD_COMPLETED_LIMIT, type Ticket } from "../types";

export type BoardColumn = "waiting" | "attending" | "completed";
export type BoardAction =
  | { type: "move"; beforeTicketId: string | null }
  | { type: "call" | "complete" };

export type BoardChange = BoardAction & { id: string };
export type BoardCards = Record<BoardColumn, Ticket[]>;

// Project only the visible move. The server still decides who attended and when.
export function previewChange(cards: BoardCards, change: BoardChange): BoardCards {
  const from = change.type === "complete" ? "attending" : "waiting";
  const ticket = cards[from].find(item => item.id === change.id);
  if (!ticket) return cards;
  const rest = cards[from].filter(item => item !== ticket);
  if (change.type === "move") {
    const at = change.beforeTicketId === null ? rest.length : rest.findIndex(item => item.id === change.beforeTicketId);
    if (at < 0) return cards;
    rest.splice(at, 0, ticket);
    return { ...cards, waiting: rest };
  }
  if (change.type === "call") {
    const attending: Ticket[] = [...cards.attending, { ...ticket, status: "attending" }];
    attending.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return { ...cards, waiting: rest, attending };
  }
  // The completed page uses newest creation first, even for out-of-order calls.
  const completed: Ticket[] = [{ ...ticket, status: "completed" }, ...cards.completed];
  completed.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { ...cards, attending: rest, completed: completed.slice(0, BOARD_COMPLETED_LIMIT) };
}

type Position = { x: number; y: number };
type Bounds = { top: number; bottom: number; left: number; right: number };

// A waiting card denotes the slot before it. The column itself denotes the end.
// On tablets two cards share a row, so the horizontal position matters too.
export function waitingSlot(
  pointer: Position,
  waiting: readonly string[],
  active: string,
  rectOf: (id: string) => Bounds | undefined,
): string {
  const source = waiting.indexOf(active);
  for (const [i, id] of waiting.entries()) {
    const rect = rectOf(id);
    if (!rect) continue;
    if (pointer.y < rect.top) return id;
    if (pointer.y > rect.bottom) continue;
    const next = waiting[i + 1];
    if (pointer.x > rect.right && next && rectOf(next)?.top === rect.top) continue;
    if (pointer.x < rect.left || i === source) return id;
    const middle = (rect.top + rect.bottom) / 2;
    // At the midpoint, prefer the direction of travel.
    const before = Math.abs(pointer.y - middle) < 3 ? i < source : pointer.y < middle;
    return before ? id : next ?? "waiting";
  }
  return "waiting";
}

export function boardAction(
  source: Pick<Ticket, "id" | "status">,
  target: string | null,
  waiting: readonly string[],
  currentId: string | null,
  canReorder: boolean,
): BoardAction | null {
  if (!target) return null;
  if (source.status === "attending") {
    return source.id === currentId && target === "completed" ? { type: "complete" } : null;
  }
  const index = waiting.indexOf(source.id);
  if (source.status !== "waiting" || index < 0) return null;
  if (target === "attending") return currentId === null ? { type: "call" } : null;
  if (!canReorder || target === source.id) return null;
  const beforeTicketId = target === "waiting" ? null : target;
  if (beforeTicketId !== null && !waiting.includes(beforeTicketId)) return null;
  if (beforeTicketId === (waiting[index + 1] ?? null)) return null;
  return { type: "move", beforeTicketId };
}
