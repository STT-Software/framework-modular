import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPublicSurvey, submitPublicSurvey } from "./publicSurveyApi";

const fetchMock = vi.fn<typeof fetch>();

describe("public survey requests", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock.mockReset());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("encodes the token, omits session credentials and sends only the answer", async () => {
    const answer = { rating: 5, comment: "Excelente atención" } as const;
    const confirmation = { answered: true, thanksMessage: "Gracias" };
    fetchMock.mockResolvedValueOnce(Response.json({ closed: false })).mockResolvedValueOnce(Response.json(confirmation));
    await expect(openPublicSurvey("a/b")).resolves.toEqual({ closed: false });
    await expect(submitPublicSurvey("a/b", answer)).resolves.toEqual(confirmation);
    const base = import.meta.env.VITE_TURNOS_API_URL?.replace(/\/$/, "") ?? "/api/turnos";
    const url = `${base}/turnos/surveys/a%2Fb`;
    const options = { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" };
    expect(fetchMock).toHaveBeenNthCalledWith(1, url, expect.objectContaining({ ...options, method: "GET", headers: undefined, body: undefined }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, url, expect.objectContaining({
      ...options, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(answer),
    }));
  });

  it.each([
    [400, "validation"], [404, "invalid"], [409, "survey-closed"], [429, "rate-limited"], [503, "server"],
  ] as const)("distinguishes HTTP %i", async (status, kind) => {
    fetchMock.mockResolvedValueOnce(Response.json({ code: kind }, { status }));
    await expect(submitPublicSurvey("token", { rating: 3 })).rejects.toMatchObject({ kind });
  });

  it("distinguishes network failures", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(openPublicSurvey("token")).rejects.toMatchObject({ kind: "network" });
  });
});
