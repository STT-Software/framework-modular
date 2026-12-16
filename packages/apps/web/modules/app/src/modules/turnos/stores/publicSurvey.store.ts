import { makeAutoObservable, runInAction } from "mobx";
import { openPublicSurvey, PublicSurveyError, submitPublicSurvey, type PublicSurvey, type Rating } from "../api/publicSurveyApi";

export const COMMENT_LIMIT = 400;
export const RATINGS = [1, 2, 3, 4, 5] as const;

type Phase = "loading" | "active" | "success" | "answered" | "expired" | "closed" | "invalid" | "error";

const messages = {
  validation: "Revisa la calificación y el comentario antes de volver a enviar.",
  "rate-limited": "Hay demasiados intentos. Espera un minuto y vuelve a intentarlo.",
  network: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo.",
  server: "El servicio no está disponible en este momento. Inténtalo de nuevo más tarde.",
};

export class PublicSurveyStore {
  phase: Phase = "loading";
  survey: PublicSurvey | null = null;
  rating: Rating | null = null;
  comment = "";
  sending = false;
  error = "";
  thanksMessage: string | null = null;
  private opening = false;

  constructor(private readonly token: string) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  async load() {
    if (this.opening || (this.phase !== "loading" && this.phase !== "error")) return;
    this.opening = true;
    this.phase = "loading";
    this.error = "";
    try {
      const survey = await openPublicSurvey(this.token);
      runInAction(() => {
        this.survey = survey;
        this.phase = survey.closed || "active";
      });
    } catch (error) {
      this.fail(error);
    } finally {
      runInAction(() => { this.opening = false; });
    }
  }

  select(value: number) {
    if (this.phase !== "active" || this.sending) return;
    this.rating = RATINGS.find((rating) => rating === value) ?? null;
  }

  setComment(value: string) {
    if (this.phase === "active" && !this.sending && this.survey?.allowComment) this.comment = value;
  }

  get canSubmit() {
    return this.phase === "active" && !this.sending && this.rating !== null && this.comment.length <= COMMENT_LIMIT;
  }

  async submit() {
    if (!this.canSubmit || !this.rating) return;
    this.sending = true;
    this.error = "";
    const comment = this.survey?.allowComment && this.comment.trim();
    try {
      const result = await submitPublicSurvey(this.token, { rating: this.rating, ...(comment && { comment }) });
      runInAction(() => {
        this.thanksMessage = result.thanksMessage;
        this.phase = "success";
      });
    } catch (error) {
      this.fail(error);
    } finally {
      runInAction(() => { this.sending = false; });
    }
  }

  private fail(error: unknown) {
    const kind = error instanceof PublicSurveyError ? error.kind : "server";
    if (kind === "invalid") this.phase = "invalid";
    else if (kind === "survey-closed") this.phase = "closed";
    else {
      this.error = messages[kind];
      if (this.phase === "loading") this.phase = "error";
    }
  }
}
