import { useEffect, useState } from "react";
import { AccessError, adminAccessStore } from "@/modules/business-access";
import { readLiveEvents } from "../api/liveEvents";
import { eventsUrl, operationApi, roomQuery } from "../api/operationApi";
import type { RoomScreen } from "../types";

type DisplayState = RoomScreen | "loading" | "denied" | "offline";

function accessEnded(error: unknown) {
  return error instanceof AccessError && ["session-expired", "forbidden", "not-found"].includes(error.kind);
}

/** Keep the projection separate from the operator store. A screen never needs the team, contacts or ticket details. */
export function useRoomDisplay(businessId: string, queueId?: string) {
  const [state, setState] = useState<DisplayState>("loading");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let refreshTimer: number | undefined;
    let reconnectTimer: number | undefined;
    let revision = 0;
    let live = false;
    const deny = () => {
      if (signal.aborted) return;
      controller.abort();
      setState("denied");
    };
    function schedule(delay: number) {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(refresh, delay);
    }
    async function refresh() {
      if (signal.aborted) return;
      const request = ++revision;
      try {
        const result = await adminAccessStore.withToken((token) => operationApi.roomDisplay(token, businessId, queueId));
        if (signal.aborted || revision !== request) return;
        setState(result);
        // Recover missed notifications, including proxies that silently buffer SSE.
        schedule(live ? 30000 : 5000);
      } catch (error) {
        if (signal.aborted || revision !== request) return;
        if (accessEnded(error)) return deny();
        setState("offline");
        schedule(5000);
      }
    }
    function notify(type: string) {
      if (type === "access.revoked") return deny();
      live = true;
      if (type === "ping" || type === "survey.answered") return;
      if (type === "room-screen.updated" || type === "config.updated") {
        // Drop the previous view immediately when name visibility or queue selection changes.
        setState((previous) => (typeof previous === "string" ? previous : { ...previous, current: null, calls: [], upcoming: [] }));
      }
      revision++;
      schedule(100);
    }
    async function listen() {
      if (signal.aborted) return;
      try {
        await readLiveEvents(eventsUrl("admin", businessId) + roomQuery(queueId, "display"), signal, notify);
      } catch (error) {
        if (accessEnded(error)) return deny();
      }
      if (signal.aborted) return;
      live = false;
      schedule(0);
      reconnectTimer = window.setTimeout(listen, 5000);
    }
    async function start() {
      if (signal.aborted) return;
      try {
        if (!(await adminAccessStore.ensureSession())) return deny();
        if (signal.aborted) return;
        void refresh();
        void listen();
      } catch (error) {
        if (signal.aborted) return;
        if (accessEnded(error)) return deny();
        setState("offline");
        reconnectTimer = window.setTimeout(start, 5000);
      }
    }
    void Promise.resolve().then(start);
    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(reconnectTimer);
    };
  }, [businessId, queueId]);
  return state;
}
