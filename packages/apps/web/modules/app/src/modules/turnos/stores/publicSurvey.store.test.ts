import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicSurvey } from "../api/publicSurveyApi";
import { PublicSurveyStore } from "./publicSurvey.store";

const survey: PublicSurvey = {
  businessName: "Café", queueName: "Caja", question: "¿Cómo fue la atención?",
  allowComment: true, closed: false, expiresAt: "2030-02-12T10:00:00Z", thanksMessage: null,
};
const fetchMock = vi.fn<typeof fetch>();
const confirmation = { answered: true, thanksMessage: "¡Gracias!" };

async function open(overrides: Partial<PublicSurvey> = {}) {
  const store = new PublicSurveyStore("token");
  fetchMock.mockResolvedValueOnce(Response.json({ ...survey, ...overrides }));
  await store.load();
  return store;
}

describe("public survey page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock.mockReset());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("loads only once and requires a whole rating from 1 to 5", async () => {
    const store = new PublicSurveyStore("token");
    fetchMock.mockResolvedValueOnce(Response.json(survey));
    const opening = store.load();
    expect(store.phase).toBe("loading");
    expect(store.canSubmit).toBe(false);
    await Promise.all([opening, store.load()]);
    expect(store.phase).toBe("active");
    expect(store.survey).toEqual(survey);
    await store.submit();
    for (const value of [1, 2, 3, 4, 5]) {
      store.select(value);
      expect(store.canSubmit).toBe(true);
    }
    for (const value of [0, -1, 2.5, 6, NaN]) {
      store.select(value);
      expect(store.canSubmit).toBe(false);
      await store.submit();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("limits comments to 400 characters, freezes the answer in flight and confirms it once", async () => {
    const store = await open();
    store.select(4);
    store.setComment("x".repeat(401));
    await store.submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    store.setComment("x".repeat(400));
    expect(store.canSubmit).toBe(true);
    store.setComment("  Muy bien  ");
    fetchMock.mockResolvedValueOnce(Response.json(confirmation));
    const pending = store.submit();
    expect(store.sending).toBe(true);
    expect(store.canSubmit).toBe(false);
    store.select(2);
    store.setComment("Cambio");
    await Promise.all([pending, store.submit()]);
    expect(store.rating).toBe(4);
    expect(store.phase).toBe("success");
    expect(store.thanksMessage).toBe(confirmation.thanksMessage);
    await store.submit();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ rating: 4, comment: "Muy bien" }));
  });

  it.each([[false, "Texto"], [true, "   "]] as const)("omits unavailable or blank comments (allowed=%s)", async (allowComment, text) => {
    const store = await open({ allowComment });
    store.select(1);
    store.setComment(text);
    if (!allowComment) expect(store.comment).toBe("");
    fetchMock.mockResolvedValueOnce(Response.json(confirmation));
    await store.submit();
    expect(fetchMock.mock.calls[1][1]?.body).toBe('{"rating":1}');
  });

  it.each(["answered", "expired"] as const)("never submits an invitation marked %s", async (closed) => {
    const store = await open({ closed });
    expect(store.phase).toBe(closed);
    store.select(5);
    await store.submit();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an unavailable link on 404", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const store = new PublicSurveyStore("unknown");
    await store.load();
    expect(store.phase).toBe("invalid");
    expect(store.canSubmit).toBe(false);
  });

  it.each(["answered", "expired"] as const)("checks a lost or failed POST and closes as %s without showing the answer", async closed => {
    for (const failure of ["network", "server"]) {
      const store = await open();
      store.select(3);
      store.setComment("Private feedback");
      if (failure === "network") fetchMock.mockRejectedValueOnce(new TypeError("offline"));
      else fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
      fetchMock.mockResolvedValueOnce(Response.json({ ...survey, closed }));
      await store.submit();
      expect(fetchMock.mock.calls.at(-1)?.[1]?.method).toBe("GET");
      expect(store).toMatchObject({ phase: closed, rating: null, comment: "", error: "", sending: false, canSubmit: false });
    }
  });

  it.each(["answered", "expired"] as const)("uses the structured 409 reason %s without another GET", async reason => {
    const store = await open();
    store.select(3);
    fetchMock.mockResolvedValueOnce(Response.json({ code: "survey-closed", fields: { reason: [reason] } }, { status: 409 }));
    await store.submit();
    expect(store.phase).toBe(reason);
    expect(store.rating).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["answered", "expired"] as const)("checks an older 409 to distinguish %s", async closed => {
    const store = await open();
    store.select(3);
    fetchMock.mockResolvedValueOnce(Response.json({ code: "survey-closed" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ ...survey, closed }));
    await store.submit();
    expect(store.phase).toBe(closed);
    expect(store.rating).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each(["manual", "online"])("keeps the draft offline and verifies without another POST on %s recovery", async mode => {
    const store = await open();
    store.select(3);
    store.setComment("Private");
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockRejectedValueOnce(new TypeError("offline"));
    await store.submit();
    expect(store).toMatchObject({ phase: "active", rating: 3, comment: "Private", canSubmit: true });
    expect(store.error).toContain("pudo haberse guardado");
    expect(store.error).not.toMatch(/venció|no se guardó/i);
    fetchMock.mockResolvedValueOnce(Response.json({ ...survey, closed: "answered" }));
    const verification = mode === "manual" ? store.submit() : store.verifyWhenOnline();
    expect(store.verifying).toBe(true);
    expect(store.canSubmit).toBe(false);
    await Promise.all([verification, store.submit(), store.verifyWhenOnline()]);
    expect(store).toMatchObject({ phase: "answered", rating: null, comment: "", sending: false });
    expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET", "GET"]);
  });

  it("only resubmits on an explicit retry when the verification finds the survey open", async () => {
    const store = await open();
    store.select(3);
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockRejectedValueOnce(new TypeError("offline"));
    await store.submit();
    fetchMock.mockResolvedValueOnce(Response.json(survey)).mockResolvedValueOnce(Response.json(confirmation));
    await store.submit();
    expect(store).toMatchObject({ phase: "success", rating: 3, error: "" });
    expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "POST", "GET", "GET", "POST"]);
  });

  it("does not automatically send a second answer if the survey is still open", async () => {
    const store = await open();
    store.select(3);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 502 })).mockResolvedValueOnce(Response.json(survey));
    await store.submit();
    expect(store.phase).toBe("active");
    expect(store.error).toContain("sigue abierta");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("closes the form on a concurrent 409 survey-closed", async () => {
    const store = await open();
    store.select(5);
    fetchMock.mockResolvedValueOnce(Response.json({ code: "survey-closed" }, { status: 409 }))
      .mockRejectedValueOnce(new TypeError("offline"));
    await store.submit();
    expect(store.phase).toBe("closed");
    expect(store.canSubmit).toBe(false);
    expect(store.sending).toBe(false);
  });

  it("allows retry after a failed load and preserves input after a failed submission", async () => {
    const store = new PublicSurveyStore("token");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await store.load();
    expect(store.phase).toBe("error");
    fetchMock.mockResolvedValueOnce(Response.json(survey));
    await store.load();
    store.select(3);
    store.setComment("Texto");
    for (const status of [400, 429]) {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));
      await store.submit();
      expect(store.phase).toBe("active");
      expect(store.comment).toBe("Texto");
      expect(store.error).toBeTruthy();
      expect(store.canSubmit).toBe(true);
    }
  });
});
