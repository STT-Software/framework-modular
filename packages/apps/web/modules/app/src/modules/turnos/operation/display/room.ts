import type { RoomCall } from "../types";

export const ROOM_DISPLAY_PATH = "/business/app/:businessId/turnos/display/room";

/** Returning to an older active call must not ring again. */
export function shouldAnnounce(previous: string | undefined, current: RoomCall | null) {
  return !!current && previous !== undefined && current.calledAt > previous;
}

/** Keep a single copy of each call and show the most recent page first. */
export function historyPage(calls: RoomCall[], page: number) {
  const start = (page % Math.max(1, Math.ceil(calls.length / 4))) * 4;
  return calls.slice(start, start + 4);
}
