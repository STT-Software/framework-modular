import { loadProfilePreferences, superAdminSessionStore, type ProfilePreferences } from "@/modules/super-admin-auth";

export const DEFAULT_ASSISTANT_TITLE = "Asistente Necto";
export const MAX_STORED_CONVERSATIONS = 30;

const HISTORY_STORAGE_PREFIX = "ws_assistant_history_";
const MEMORY_STORAGE_PREFIX = "ws_assistant_memory_";
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export interface AssistantTitleMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantStoredMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export interface AssistantConversation {
  id: string;
  title: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  messages: AssistantStoredMessage[];
}

export type AssistantHistoryGroupLabel = "Hoy" | "Ayer" | "Anteriores";

export interface AssistantHistoryGroup {
  label: AssistantHistoryGroupLabel;
  items: AssistantConversation[];
}

export interface ComposerKeyEventLike {
  key: string;
  shiftKey: boolean;
  isComposing?: boolean;
}

/**
 * Derives the assistant panel header title from the conversation messages.
 * Returns the default title until the user sends their first message, then returns
 * a single-line normalized version of that first prompt (CSS `truncate` handles visual clipping).
 */
export function formatAssistantTitle(messages: readonly AssistantTitleMessage[]): string {
  const firstUserMessage = messages.find((message) => message.role === "user");
  if (!firstUserMessage) {
    return DEFAULT_ASSISTANT_TITLE;
  }

  const normalized = firstUserMessage.text.replace(/\s+/g, " ").trim();
  return normalized || DEFAULT_ASSISTANT_TITLE;
}

/**
 * Formats the conversation start time in the account's timezone, or local time when unspecified.
 */
export function formatAssistantTimestamp(date: Date, preferences?: ProfilePreferences): string {
  const accountId = superAdminSessionStore.superAdmin?.id;
  const region = preferences ?? (accountId ? loadProfilePreferences(accountId) : undefined);
  return new Intl.DateTimeFormat(region?.language ?? "es-CO", {
    timeZone: region?.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
}

/**
 * Returns true when a keydown event in the composer textarea should submit the message
 * (Enter without Shift and outside an active IME composition session).
 */
export function shouldSubmitComposerKey(event: ComposerKeyEventLike): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing;
}

/**
 * Composes an assistant user message by combining optional text with an optional attached filename.
 * Returns an empty string when both inputs are blank.
 */
export function composeAssistantMessage(
  text: string,
  attachedFileName?: string | null,
): string {
  const trimmedText = text.trim();
  const trimmedFile = attachedFileName?.trim().replace(/[\r\n]+/gu, " ") ?? "";

  if (!trimmedFile) return trimmedText;
  const attachment = `[Archivo adjunto: ${trimmedFile}]`;
  return trimmedText ? `${trimmedText}\n${attachment}` : attachment;
}

/**
 * Combines pre-existing composer text with a live speech recognition transcript
 * using a single separator space when both parts are non-empty.
 */
export function appendDictationTranscript(baseText: string, transcript: string): string {
  const trimmedBase = baseText.trimEnd();
  const trimmedTranscript = transcript.trim();

  if (!trimmedBase) {
    return trimmedTranscript;
  }
  if (!trimmedTranscript) {
    return trimmedBase;
  }
  return `${trimmedBase} ${trimmedTranscript}`;
}

/**
 * Returns the per-account `localStorage` key used to persist assistant conversations.
 */
export function assistantHistoryStorageKey(accountId: string): string {
  return `${HISTORY_STORAGE_PREFIX}${accountId}`;
}

/**
 * Returns the per-account `localStorage` key used to persist the assistant memory preference.
 */
export function assistantMemoryStorageKey(accountId: string): string {
  return `${MEMORY_STORAGE_PREFIX}${accountId}`;
}

/**
 * Loads the assistant memory preference for the given SuperAdmin account.
 * Defaults to `true` unless explicitly disabled (`"false"`).
 */
export function loadAssistantMemoryEnabled(accountId: string | null | undefined): boolean {
  const normalizedAccountId = accountId?.trim();
  if (!normalizedAccountId) {
    return true;
  }

  try {
    if (typeof localStorage === "undefined") {
      return true;
    }
    return localStorage.getItem(assistantMemoryStorageKey(normalizedAccountId)) !== "false";
  } catch {
    return true;
  }
}

/**
 * Persists the assistant memory preference for the given SuperAdmin account.
 * Silently ignores missing account IDs or storage errors.
 */
export function saveAssistantMemoryEnabled(
  accountId: string | null | undefined,
  enabled: boolean,
): void {
  const normalizedAccountId = accountId?.trim();
  if (!normalizedAccountId) {
    return;
  }

  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(
      assistantMemoryStorageKey(normalizedAccountId),
      enabled ? "true" : "false",
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function parseTimestampMs(isoDate: string): number {
  const ms = Date.parse(isoDate);
  return Number.isNaN(ms) ? 0 : ms;
}

function sortConversationsNewestFirst(
  conversations: readonly AssistantConversation[],
): AssistantConversation[] {
  return [...conversations].sort(
    (a, b) => parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt),
  );
}

function parseStoredMessage(raw: unknown): AssistantStoredMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    !candidate.id.trim() ||
    (candidate.role !== "user" && candidate.role !== "assistant") ||
    typeof candidate.text !== "string"
  ) {
    return null;
  }
  return {
    id: candidate.id,
    role: candidate.role,
    text: candidate.text,
  };
}

function parseStoredConversation(raw: unknown): AssistantConversation | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    !candidate.id.trim() ||
    !Array.isArray(candidate.messages)
  ) {
    return null;
  }

  const messages = candidate.messages
    .map(parseStoredMessage)
    .filter((message): message is AssistantStoredMessage => message !== null);

  const fallbackIso = new Date(0).toISOString();
  const createdAt =
    typeof candidate.createdAt === "string" && candidate.createdAt.trim()
      ? candidate.createdAt
      : fallbackIso;
  const updatedAt =
    typeof candidate.updatedAt === "string" && candidate.updatedAt.trim()
      ? candidate.updatedAt
      : createdAt;
  const title =
    typeof candidate.title === "string" && candidate.title.trim()
      ? candidate.title
      : formatAssistantTitle(messages);

  return {
    id: candidate.id,
    title,
    createdAt,
    updatedAt,
    messages,
  };
}

/**
 * Loads and validates the stored assistant conversation history for the given SuperAdmin account.
 * Returns an empty array if `accountId` is missing or `localStorage` cannot be read.
 */
export function loadAssistantHistory(
  accountId: string | null | undefined,
): AssistantConversation[] {
  const normalizedAccountId = accountId?.trim();
  if (!normalizedAccountId) {
    return [];
  }

  try {
    if (typeof localStorage === "undefined") {
      return [];
    }
    const raw = localStorage.getItem(assistantHistoryStorageKey(normalizedAccountId));
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const valid = parsed
      .map(parseStoredConversation)
      .filter((entry): entry is AssistantConversation => entry !== null);

    return sortConversationsNewestFirst(valid).slice(0, MAX_STORED_CONVERSATIONS);
  } catch {
    return [];
  }
}

/**
 * Persists up to `MAX_STORED_CONVERSATIONS` assistant conversations sorted newest-first
 * under the given SuperAdmin account key. Silently ignores storage errors.
 */
export function saveAssistantHistory(
  accountId: string | null | undefined,
  conversations: readonly AssistantConversation[],
): void {
  const normalizedAccountId = accountId?.trim();
  if (!normalizedAccountId) {
    return;
  }

  const payload = sortConversationsNewestFirst(conversations).slice(0, MAX_STORED_CONVERSATIONS);

  try {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(
      assistantHistoryStorageKey(normalizedAccountId),
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/**
 * Inserts or updates a conversation by `id`, keeping the list ordered newest `updatedAt` first
 * and capped at `MAX_STORED_CONVERSATIONS`. Does not mutate the input array.
 */
export function upsertAssistantConversation(
  conversations: readonly AssistantConversation[],
  entry: AssistantConversation,
): AssistantConversation[] {
  const withoutExisting = conversations.filter((item) => item.id !== entry.id);
  return sortConversationsNewestFirst([entry, ...withoutExisting]).slice(
    0,
    MAX_STORED_CONVERSATIONS,
  );
}

/**
 * Formats an ISO date string into a compact relative Spanish timestamp:
 * `< 1 min` -> `"Ahora"`, `< 60 min` -> `"${mins} min"`, `< 24 h` -> `"${hours} h"`,
 * `< 30 d` -> `"${days} d"`, otherwise local `dd/MM`.
 */
export function formatRelativeConversationTime(isoDate: string, now = new Date()): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMins = Math.floor(diffMs / MS_PER_MINUTE);
  if (diffMins < 1) {
    return "Ahora";
  }
  if (diffMins < 60) {
    return `${diffMins} min`;
  }

  const diffHours = Math.floor(diffMs / MS_PER_HOUR);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }

  const diffDays = Math.floor(diffMs / MS_PER_DAY);
  if (diffDays < 30) {
    return `${diffDays} d`;
  }

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function toLocalDayEpoch(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Groups conversations into `"Hoy"`, `"Ayer"`, and `"Anteriores"` based on local calendar day
 * difference from `now`, preserving newest-first order and omitting empty groups.
 */
export function groupAssistantConversations(
  conversations: readonly AssistantConversation[],
  now = new Date(),
): AssistantHistoryGroup[] {
  if (conversations.length === 0) {
    return [];
  }

  const sorted = sortConversationsNewestFirst(conversations);
  const todayEpoch = toLocalDayEpoch(now);

  const buckets: Record<AssistantHistoryGroupLabel, AssistantConversation[]> = {
    Hoy: [],
    Ayer: [],
    Anteriores: [],
  };

  for (const conversation of sorted) {
    const updatedDate = new Date(conversation.updatedAt);
    if (Number.isNaN(updatedDate.getTime())) {
      buckets.Anteriores.push(conversation);
      continue;
    }

    const dayDiff = Math.round((todayEpoch - toLocalDayEpoch(updatedDate)) / MS_PER_DAY);
    if (dayDiff <= 0) {
      buckets.Hoy.push(conversation);
    } else if (dayDiff === 1) {
      buckets.Ayer.push(conversation);
    } else {
      buckets.Anteriores.push(conversation);
    }
  }

  const orderedLabels: AssistantHistoryGroupLabel[] = ["Hoy", "Ayer", "Anteriores"];
  return orderedLabels
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, items: buckets[label] }));
}
