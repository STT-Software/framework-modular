const BASE_URL = (import.meta.env.VITE_TURNOS_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api/turnos";

export interface PublicSurvey {
  businessName: string;
  queueName: string;
  question: string;
  allowComment: boolean;
  thanksMessage: string | null;
  expiresAt: string;
  closed: false | "answered" | "expired";
}

export type Rating = 1 | 2 | 3 | 4 | 5;
export interface SurveyAnswer {
  rating: Rating;
  comment?: string;
}

export interface SurveyConfirmation {
  answered: true;
  thanksMessage: string | null;
}

type ErrorKind = "invalid" | "survey-closed" | "validation" | "rate-limited" | "network" | "server";

export class PublicSurveyError extends Error {
  constructor(readonly kind: ErrorKind) {
    super(kind);
    this.name = "PublicSurveyError";
  }
}

function errorKind(status: number): ErrorKind {
  switch (status) {
    case 400: return "validation";
    case 404: return "invalid";
    case 409: return "survey-closed";
    case 429: return "rate-limited";
    default: return "server";
  }
}

// El enlace es la única credencial. Estas solicitudes no usan la sesión del negocio.
async function request<T>(token: string, answer?: SurveyAnswer): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${BASE_URL}/turnos/surveys/${encodeURIComponent(token)}`, {
      method: answer ? "POST" : "GET",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers: answer && { "Content-Type": "application/json" },
      body: answer && JSON.stringify(answer),
      signal: controller.signal,
    });
    if (!response.ok) throw new PublicSurveyError(errorKind(response.status));
    return await response.json() as T;
  } catch (error) {
    if (error instanceof PublicSurveyError) throw error;
    throw new PublicSurveyError(error instanceof SyntaxError ? "server" : "network");
  } finally {
    clearTimeout(timer);
  }
}

export const openPublicSurvey = (token: string) => request<PublicSurvey>(token);
export const submitPublicSurvey = (token: string, payload: SurveyAnswer) => request<SurveyConfirmation>(token, payload);
