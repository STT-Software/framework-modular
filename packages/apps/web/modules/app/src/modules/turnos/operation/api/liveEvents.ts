import { AccessError, adminAccessStore } from "@/modules/business-access";

/** Both Turnos and the room refresh their own data on SSE notifications. */
export async function readLiveEvents(url: string, signal: AbortSignal, notify: (type: string) => void) {
  const response = await adminAccessStore.withToken(async (token) => {
    const result = await fetch(url, {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
      signal,
    });
    if (result.status === 401) throw new AccessError("session-expired", 401, "No session");
    return result;
  });
  if (signal.aborted) return;
  if (response.status === 403 || response.status === 404) return notify("access.revoked");
  if (!response.ok || !response.body) throw new Error(`events ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (!signal.aborted) {
    const { value, done } = await reader.read();
    if (done || signal.aborted) return;
    const blocks = (buffer + value).split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const type = /^event: *([^\r\n]+)/m.exec(block)?.[1];
      if (type && !signal.aborted) notify(type);
    }
  }
}
