import { makeAutoObservable, runInAction } from "mobx";
import { openPublicSurvey, PublicSurveyError, submitPublicSurvey, type PublicSurvey, type Rating, type SurveyClosure } from "../api/publicSurveyApi";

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
  private submitting = false;
  verifying = false;
  private uncertain = false;

  get sending() {
    return this.submitting || this.verifying;
  }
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
    this.submitting = true;
    this.error = "";
    try {
      if (this.uncertain && !(await this.verifyStatus("retry"))) return;
      const comment = this.survey?.allowComment && this.comment.trim();
      const result = await submitPublicSurvey(this.token, { rating: this.rating, ...(comment && { comment }) });
      runInAction(() => {
        this.thanksMessage = result.thanksMessage;
        this.phase = "success";
      });
    } catch (error) {
      if (error instanceof PublicSurveyError && error.kind === "survey-closed") {
        if (error.reason) this.close(error.reason);
        else await this.verifyStatus("conflict");
      } else if (!(error instanceof PublicSurveyError) || error.kind === "network" || error.kind === "server") {
        await this.verifyStatus("uncertain");
      } else {
        this.fail(error);
      }
    } finally {
      runInAction(() => { this.submitting = false; });
    }
  }

  async verifyWhenOnline() {
    if (this.uncertain && !this.sending) await this.verifyStatus("uncertain");
  }

  private close(reason: SurveyClosure | "closed") {
    this.phase = reason;
    this.rating = null;
    this.comment = "";
    this.error = "";
    this.uncertain = false;
  }

  // Only an explicit open result permits a manual retry. A check never sends a rating.
  private async verifyStatus(source: "retry" | "conflict" | "uncertain"): Promise<boolean> {
    this.verifying = true;
    this.error = "";
    try {
      const survey = await openPublicSurvey(this.token);
      if (survey.closed || source === "conflict") {
        this.close(survey.closed || "closed");
        return false;
      }
      runInAction(() => {
        this.survey = survey;
        this.uncertain = false;
        if (source !== "retry") this.error = "La encuesta sigue abierta. Puedes volver a enviar tu respuesta.";
      });
      return true;
    } catch {
      if (source === "conflict") this.close("closed");
      else runInAction(() => {
        this.uncertain = true;
        this.error = "Se interrumpió la conexión y no pudimos confirmar el envío. Tu respuesta pudo haberse guardado. Cuando recuperes la conexión, pulsa «Enviar respuesta». Primero verificaremos si ya llegó.";
      });
      return false;
    } finally {
      runInAction(() => { this.verifying = false; });
    }
  }

  private fail(error: unknown) {
    const { kind, reason } = error instanceof PublicSurveyError ? error : new PublicSurveyError("server");
    if (kind === "invalid") this.phase = "invalid";
    else if (kind === "survey-closed") this.close(reason ?? "closed");
    else {
      this.error = messages[kind];
      if (this.phase === "loading") this.phase = "error";
    }
  }
}
