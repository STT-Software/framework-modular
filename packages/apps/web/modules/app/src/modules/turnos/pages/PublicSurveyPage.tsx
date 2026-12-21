import { observer } from "mobx-react-lite";
import { useEffect, useMemo } from "react";
import { Link, useParams } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Button } from "@/elements/ui/button";
import { ThemeIconButton } from "@/shell";
import { PageMeta } from "@/shell/meta";
import type { Rating } from "../api/publicSurveyApi";
import { COMMENT_LIMIT, PublicSurveyStore, RATINGS } from "../stores/publicSurvey.store";
import "../styles/public-survey.css";

const labels = { 1: "Muy insatisfecho", 2: "Insatisfecho", 3: "Neutral", 4: "Satisfecho", 5: "Excelente" };

const notices = {
  answered: ["Esta encuesta ya recibió una respuesta", "La respuesta quedó registrada. Solo se admite una por turno."],
  expired: ["Este enlace venció", "El plazo para responder la encuesta terminó. Gracias por tu interés."],
  closed: ["Encuesta cerrada", "Este enlace ya no admite respuestas. No pudimos verificar el motivo del cierre."],
  invalid: ["Enlace no disponible", "No encontramos esta encuesta. Revisa que hayas abierto el enlace completo del correo."],
};

function Ticket() {
  return (
    <svg className="ts-ticket" viewBox="0 0 64 56" fill="none" aria-hidden="true">
      <rect x="15" y="6" width="44" height="31" rx="6" fill="#FF3F1A" transform="rotate(12 15 6)" />
      <g transform="rotate(-12 28 30)">
        <path d="M9 13h39a5 5 0 015 5v7a5 5 0 000 10v7a5 5 0 01-5 5H9a5 5 0 01-5-5v-7a5 5 0 000-10v-7a5 5 0 015-5" fill="#190088" />
        <path d="M39 14v32" stroke="#97D6DF" strokeWidth="2" strokeDasharray="3 3" />
        <path d="m15 30 5 5 10-11" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M51 0q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" fill="#97D6DF" />
    </svg>
  );
}

const mouths = { 1: "M12 29q8-12 16 0", 2: "M14 27q6-5 12 0", 3: "M14 26h12", 4: "M13 24q7 9 14 0", 5: "M12 23h16a8 8 0 01-16 0Z" };

function Face({ rating }: { rating: Rating }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#190088" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill={rating < 3 ? "#EFE6D3" : rating === 3 ? "#ECECEC" : "#97D6DF"} />
      {rating === 5 ? <path d="M10 17q3-6 6 0m8 0q3-6 6 0" /> : <path d="M13 15v2m14-2v2" strokeWidth="3.5" />}
      {rating === 1 && <path d="m10 9 6 3m8 0 6-3" />}
      <path d={mouths[rating]} fill={rating === 5 ? "#190088" : "none"} />
    </svg>
  );
}

const SurveyForm = observer(({ store }: { store: PublicSurveyStore }) => {
  const { survey, rating, sending } = store;
  if (!survey) return null;
  const expiry = new Date(survey.expiresAt).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });
  return (
    <form onSubmit={(event) => { event.preventDefault(); void store.submit(); }} aria-busy={sending}>
      <div className="ts-business">
        <Ticket />
        <div><strong>{survey.businessName}</strong><p>Fila · {survey.queueName}</p></div>
      </div>
      <h1 id="survey-question">{survey.question}</h1>
      <div className="ts-ratings" role="radiogroup" aria-labelledby="survey-question" aria-required="true">
        {RATINGS.map((value) => (
          <label key={value} title={labels[value]}>
            <input type="radio" name="rating" value={value} aria-label={`${value} de 5, ${labels[value]}`}
              checked={rating === value} disabled={sending} onChange={() => store.select(value)} />
            <span><Face rating={value} />{value}</span>
          </label>
        ))}
      </div>
      <div className="ts-scale" aria-hidden="true"><span>{labels[1]}</span><span>{labels[5]}</span></div>
      {survey.allowComment && (
        <div className="ts-comment">
          <label htmlFor="survey-comment"><strong>Comentario</strong> (opcional)</label>
          <span id="survey-counter">{store.comment.length} / {COMMENT_LIMIT}</span>
          <textarea id="survey-comment" rows={3} maxLength={COMMENT_LIMIT} aria-describedby="survey-counter"
            placeholder="Cuéntanos más sobre tu experiencia" value={store.comment} disabled={sending}
            onChange={(event) => store.setComment(event.target.value)} />
        </div>
      )}
      {store.verifying && <p role="status">No pudimos confirmar el envío. Estamos verificando si llegó tu respuesta.</p>}
      {store.error && <p role="alert">{store.error}</p>}
      <Button className="ts-action" type="submit" size="lg" disabled={!store.canSubmit} loading={sending}>
        {store.verifying ? "Verificando…" : sending ? "Enviando…" : "Enviar respuesta"}
      </Button>
      <p className="ts-expiry">
        <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" />
        </svg>
        <span>Disponible hasta el <time dateTime={survey.expiresAt}>{expiry}</time></span>
      </p>
    </form>
  );
});

const SurveyContent = observer(({ store }: { store: PublicSurveyStore }) => {
  const { phase } = store;
  if (phase === "loading") return (
    <SkeletonGroup className="sk-stack" label="Cargando encuesta">
      <Skeleton width="55%" height={44} /><Skeleton height={32} />
      <Skeleton height={92} /><Skeleton height={110} /><Skeleton height={48} />
    </SkeletonGroup>
  );
  if (phase === "active") return <SurveyForm store={store} />;

  const [title, message] = phase === "success"
    ? ["¡Gracias por tu respuesta!", store.thanksMessage || "Tu opinión quedó registrada."]
    : phase === "error" ? ["No pudimos abrir la encuesta", store.error] : notices[phase];
  return (
    <div className="ts-notice" role="status">
      <Ticket />
      <h1>{title}</h1>
      <p>{message}</p>
      {phase === "success" && store.rating && (
        <strong><Face rating={store.rating} />Tu calificación fue {store.rating} de 5 · {labels[store.rating]}</strong>
      )}
      {phase === "error" && <Button className="ts-action" onClick={store.load}>Volver a intentar</Button>}
    </div>
  );
});

export default function PublicSurveyPage() {
  const { token = "" } = useParams();
  const store = useMemo(() => new PublicSurveyStore(token), [token]);
  useEffect(() => {
    void store.load();
    window.addEventListener("online", store.verifyWhenOnline);
    return () => window.removeEventListener("online", store.verifyWhenOnline);
  }, [store]);

  return (
    <div className="ts-page">
      <PageMeta title="Encuesta de satisfacción | Necto" />
      <header><NectoLogo width={161} height={23} /><ThemeIconButton className="ts-theme" /></header>
      <main aria-live="polite"><SurveyContent store={store} /></main>
      <footer>
        <nav aria-label="Enlaces legales">
          <Link to="/terminos">Términos</Link><Link to="/privacidad">Privacidad</Link><Link to="/cookies">Cookies</Link>
        </nav>
      </footer>
    </div>
  );
}
