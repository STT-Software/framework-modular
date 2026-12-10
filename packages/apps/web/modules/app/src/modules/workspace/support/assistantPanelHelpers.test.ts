import { afterEach, describe, expect, it, vi } from "vitest";
import { replyToSupportQuestion } from "./supportKnowledge";
import {
  DEFAULT_ASSISTANT_TITLE,
  MAX_STORED_CONVERSATIONS,
  appendDictationTranscript,
  assistantHistoryStorageKey,
  assistantMemoryStorageKey,
  composeAssistantMessage,
  formatAssistantTimestamp,
  formatAssistantTitle,
  formatRelativeConversationTime,
  groupAssistantConversations,
  loadAssistantHistory,
  loadAssistantMemoryEnabled,
  saveAssistantHistory,
  saveAssistantMemoryEnabled,
  shouldSubmitComposerKey,
  upsertAssistantConversation,
  type AssistantConversation,
} from "./assistantPanelHelpers";

function makeConversation(
  id: string,
  updatedAt: string,
  overrides: Partial<AssistantConversation> = {},
): AssistantConversation {
  return {
    id,
    title: overrides.title ?? `Consulta ${id}`,
    createdAt: overrides.createdAt ?? updatedAt,
    updatedAt,
    messages: overrides.messages ?? [{ id: `m-${id}`, role: "user", text: `Consulta ${id}` }],
  };
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
    clear: vi.fn(() => {
      store.clear();
    }),
    key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
    get length() {
      return store.size;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("assistantPanelHelpers · formatAssistantTitle", () => {
  it("returns the default title when there are no user messages", () => {
    expect(formatAssistantTitle([])).toBe(DEFAULT_ASSISTANT_TITLE);
    expect(
      formatAssistantTitle([{ role: "assistant", text: "¡Hola!" }]),
    ).toBe(DEFAULT_ASSISTANT_TITLE);
  });

  it("uses the first user message with collapsed whitespace", () => {
    expect(
      formatAssistantTitle([
        { role: "assistant", text: "Bienvenida" },
        { role: "user", text: "  ¿Cómo   creo\n un negocio?  " },
        { role: "user", text: "Segunda pregunta" },
      ]),
    ).toBe("¿Cómo creo un negocio?");
  });

  it("falls back to the default title when the first user message is blank", () => {
    expect(formatAssistantTitle([{ role: "user", text: "   \n\t  " }])).toBe(
      DEFAULT_ASSISTANT_TITLE,
    );
  });
});

describe("assistantPanelHelpers · formatAssistantTimestamp", () => {
  it("respects the selected timezone across midnight and daylight saving changes", () => {
    const madrid = { language: "es-ES", timezone: "Europe/Madrid" };
    const bogota = { language: "es-CO", timezone: "America/Bogota" };
    const winter = new Date("2026-01-15T23:05:00Z");
    expect(formatAssistantTimestamp(winter, madrid)).toBe("00:05");
    expect(formatAssistantTimestamp(winter, bogota)).toBe("18:05");
    expect(formatAssistantTimestamp(new Date("2026-07-15T23:05:00Z"), madrid)).toBe("01:05");
  });
  it("formats 24-hour local hours and minutes with leading zeros", () => {
    expect(formatAssistantTimestamp(new Date(2026, 0, 15, 0, 5))).toBe("00:05");
    expect(formatAssistantTimestamp(new Date(2026, 0, 15, 9, 8))).toBe("09:08");
    expect(formatAssistantTimestamp(new Date(2026, 0, 15, 12, 38))).toBe("12:38");
    expect(formatAssistantTimestamp(new Date(2026, 0, 15, 23, 59))).toBe("23:59");
  });
});

describe("assistantPanelHelpers · shouldSubmitComposerKey", () => {
  it("submits on plain Enter", () => {
    expect(shouldSubmitComposerKey({ key: "Enter", shiftKey: false })).toBe(true);
  });

  it("does not submit on Shift+Enter, IME composition, or non-Enter keys", () => {
    expect(shouldSubmitComposerKey({ key: "Enter", shiftKey: true })).toBe(false);
    expect(shouldSubmitComposerKey({ key: "Enter", shiftKey: false, isComposing: true })).toBe(
      false,
    );
    expect(shouldSubmitComposerKey({ key: "Escape", shiftKey: false })).toBe(false);
    expect(shouldSubmitComposerKey({ key: "a", shiftKey: false })).toBe(false);
  });
});

describe("assistantPanelHelpers · composeAssistantMessage", () => {
  it("keeps an uploaded filename out of the FAQ query even when it contains line breaks or brackets", () => {
    const filename = "archivo [exportar CSV]\nfoto.png";
    const attachmentOnly = composeAssistantMessage("", filename);
    expect(attachmentOnly).toBe("[Archivo adjunto: archivo [exportar CSV] foto.png]");
    expect(replyToSupportQuestion(attachmentOnly)).toContain("no puede leer archivos");
    const question = "¿Cómo genero un código temporal?";
    expect(replyToSupportQuestion(composeAssistantMessage(question, filename))).toBe(replyToSupportQuestion(question));
  });

  it("combines trimmed text and attached filename cleanly", () => {
    expect(composeAssistantMessage("  ¿Cómo configuro pedidos?  ", "captura.png")).toBe(
      "¿Cómo configuro pedidos?\n[Archivo adjunto: captura.png]",
    );
  });

  it("handles text-only, attachment-only, and blank inputs", () => {
    expect(composeAssistantMessage("  Hola Necto  ", null)).toBe("Hola Necto");
    expect(composeAssistantMessage("   ", "  menu.pdf  ")).toBe("[Archivo adjunto: menu.pdf]");
    expect(composeAssistantMessage("   ", "   ")).toBe("");
    expect(composeAssistantMessage("")).toBe("");
  });
});

describe("assistantPanelHelpers · appendDictationTranscript", () => {
  it("joins existing base text and transcript with a single space", () => {
    expect(appendDictationTranscript("Cómo crear", "un negocio nuevo")).toBe(
      "Cómo crear un negocio nuevo",
    );
    expect(appendDictationTranscript("Cómo crear   ", "  un negocio")).toBe(
      "Cómo crear un negocio",
    );
  });

  it("handles empty base text or empty transcript cleanly", () => {
    expect(appendDictationTranscript("", "  abrir inventario  ")).toBe("abrir inventario");
    expect(appendDictationTranscript("   ", "hola")).toBe("hola");
    expect(appendDictationTranscript("Texto previo", "   ")).toBe("Texto previo");
  });
});

describe("assistantPanelHelpers · upsertAssistantConversation", () => {
  it("prepends new entries, updates existing by id, and sorts newest updatedAt first", () => {
    const older = makeConversation("c1", "2026-12-09T10:00:00.000Z");
    const middle = makeConversation("c2", "2026-12-09T11:00:00.000Z");
    const initial = [middle, older];

    const withNew = upsertAssistantConversation(
      initial,
      makeConversation("c3", "2026-12-09T12:00:00.000Z"),
    );
    expect(withNew.map((c) => c.id)).toEqual(["c3", "c2", "c1"]);
    expect(initial.map((c) => c.id)).toEqual(["c2", "c1"]);

    const updatedOlder = makeConversation("c1", "2026-12-09T13:00:00.000Z", {
      title: "Título actualizado",
    });
    const afterUpdate = upsertAssistantConversation(withNew, updatedOlder);
    expect(afterUpdate.map((c) => c.id)).toEqual(["c1", "c3", "c2"]);
    expect(afterUpdate[0]?.title).toBe("Título actualizado");
  });

  it("caps stored conversations at MAX_STORED_CONVERSATIONS keeping the newest", () => {
    const baseMs = Date.UTC(2026, 11, 1, 12, 0, 0);
    const existing = Array.from({ length: MAX_STORED_CONVERSATIONS }, (_, index) =>
      makeConversation(`c-${index}`, new Date(baseMs + index * 60_000).toISOString()),
    );

    const newest = makeConversation(
      "c-newest",
      new Date(baseMs + (MAX_STORED_CONVERSATIONS + 5) * 60_000).toISOString(),
    );
    const result = upsertAssistantConversation(existing, newest);

    expect(result).toHaveLength(MAX_STORED_CONVERSATIONS);
    expect(result[0]?.id).toBe("c-newest");
    expect(result.some((c) => c.id === "c-0")).toBe(false);
  });
});

describe("assistantPanelHelpers · formatRelativeConversationTime", () => {
  const now = new Date(2026, 11, 9, 15, 30, 0);

  it("formats sub-minute and future timestamps as Ahora", () => {
    expect(formatRelativeConversationTime(now.toISOString(), now)).toBe("Ahora");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 45_000).toISOString(), now),
    ).toBe("Ahora");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() + 10_000).toISOString(), now),
    ).toBe("Ahora");
  });

  it("formats minutes, hours, and days concisely", () => {
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 5 * 60_000).toISOString(), now),
    ).toBe("5 min");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 59 * 60_000).toISOString(), now),
    ).toBe("59 min");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 3_600_000).toISOString(), now),
    ).toBe("1 h");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 23 * 3_600_000).toISOString(), now),
    ).toBe("23 h");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 2 * 86_400_000).toISOString(), now),
    ).toBe("2 d");
    expect(
      formatRelativeConversationTime(new Date(now.getTime() - 29 * 86_400_000).toISOString(), now),
    ).toBe("29 d");
  });

  it("formats dates 30+ days old as dd/MM and handles invalid dates safely", () => {
    const olderLocal = new Date(2026, 9, 5, 10, 0, 0);
    expect(formatRelativeConversationTime(olderLocal.toISOString(), now)).toBe("05/10");
    expect(formatRelativeConversationTime("not-a-date", now)).toBe("");
  });
});

describe("assistantPanelHelpers · groupAssistantConversations", () => {
  const now = new Date(2026, 11, 9, 10, 0, 0);

  it("groups conversations into Hoy, Ayer, and Anteriores by local calendar day and omits empty groups", () => {
    const todayEarly = makeConversation("today-early", new Date(2026, 11, 9, 8, 0, 0).toISOString());
    const todayLatest = makeConversation("today-latest", new Date(2026, 11, 9, 9, 45, 0).toISOString());
    // 23:30 the previous day is < 24h ago, yet still belongs to "Ayer" by local calendar day.
    const yesterdayLate = makeConversation(
      "yesterday-late",
      new Date(2026, 11, 8, 23, 30, 0).toISOString(),
    );
    const threeDaysAgo = makeConversation("older", new Date(2026, 11, 6, 12, 0, 0).toISOString());

    const groups = groupAssistantConversations(
      [threeDaysAgo, todayEarly, yesterdayLate, todayLatest],
      now,
    );

    expect(groups.map((g) => g.label)).toEqual(["Hoy", "Ayer", "Anteriores"]);
    expect(groups[0]?.items.map((c) => c.id)).toEqual(["today-latest", "today-early"]);
    expect(groups[1]?.items.map((c) => c.id)).toEqual(["yesterday-late"]);
    expect(groups[2]?.items.map((c) => c.id)).toEqual(["older"]);
  });

  it("omits empty groups and returns an empty array for no conversations", () => {
    expect(groupAssistantConversations([], now)).toEqual([]);

    const onlyYesterday = [
      makeConversation("y1", new Date(2026, 11, 8, 14, 0, 0).toISOString()),
    ];
    const groups = groupAssistantConversations(onlyYesterday, now);
    expect(groups.map((g) => g.label)).toEqual(["Ayer"]);
  });
});

describe("assistantPanelHelpers · per-account localStorage persistence", () => {
  it("scopes history per SuperAdmin account with zero cross-account leaks", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    expect(assistantHistoryStorageKey("admin-1")).toBe("ws_assistant_history_admin-1");

    const convA = makeConversation("a1", "2026-12-09T10:00:00.000Z", { title: "Cuenta A" });
    const convB = makeConversation("b1", "2026-12-09T11:00:00.000Z", { title: "Cuenta B" });

    saveAssistantHistory("admin-a", [convA]);
    saveAssistantHistory("admin-b", [convB]);

    expect(loadAssistantHistory("admin-a").map((c) => c.id)).toEqual(["a1"]);
    expect(loadAssistantHistory("admin-b").map((c) => c.id)).toEqual(["b1"]);
    expect(loadAssistantHistory("admin-c")).toEqual([]);
  });

  it("returns empty array and no-ops safely when accountId is missing", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    saveAssistantHistory(null, [makeConversation("c1", "2026-12-09T10:00:00.000Z")]);
    saveAssistantHistory(undefined, [makeConversation("c1", "2026-12-09T10:00:00.000Z")]);
    saveAssistantHistory("   ", [makeConversation("c1", "2026-12-09T10:00:00.000Z")]);

    expect(storage.setItem).not.toHaveBeenCalled();
    expect(loadAssistantHistory(null)).toEqual([]);
    expect(loadAssistantHistory(undefined)).toEqual([]);
    expect(loadAssistantHistory("")).toEqual([]);
  });

  it("filters malformed entries, sorts newest first, and tolerates corrupt JSON or storage errors", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    storage.setItem(
      assistantHistoryStorageKey("admin-1"),
      JSON.stringify([
        null,
        { id: "", messages: [] },
        { id: "missing-messages" },
        makeConversation("older", "2026-12-08T10:00:00.000Z"),
        makeConversation("newer", "2026-12-09T10:00:00.000Z"),
      ]),
    );

    const loaded = loadAssistantHistory("admin-1");
    expect(loaded.map((c) => c.id)).toEqual(["newer", "older"]);

    storage.setItem(assistantHistoryStorageKey("admin-corrupt"), "{not valid json");
    expect(loadAssistantHistory("admin-corrupt")).toEqual([]);

    const throwingStorage = {
      ...createMemoryStorage(),
      getItem: vi.fn(() => {
        throw new Error("SecurityError");
      }),
      setItem: vi.fn(() => {
        throw new Error("QuotaExceededError");
      }),
    };
    vi.stubGlobal("localStorage", throwingStorage);

    expect(loadAssistantHistory("admin-1")).toEqual([]);
    expect(() =>
      saveAssistantHistory("admin-1", [makeConversation("c1", "2026-12-09T10:00:00.000Z")]),
    ).not.toThrow();
  });

  it("persists the assistant memory preference per account and defaults to true", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    expect(assistantMemoryStorageKey("admin-1")).toBe("ws_assistant_memory_admin-1");
    expect(loadAssistantMemoryEnabled("admin-1")).toBe(true);
    expect(loadAssistantMemoryEnabled(null)).toBe(true);

    saveAssistantMemoryEnabled("admin-1", false);
    expect(loadAssistantMemoryEnabled("admin-1")).toBe(false);
    expect(loadAssistantMemoryEnabled("admin-2")).toBe(true);

    saveAssistantMemoryEnabled("admin-1", true);
    expect(loadAssistantMemoryEnabled("admin-1")).toBe(true);
  });
});
