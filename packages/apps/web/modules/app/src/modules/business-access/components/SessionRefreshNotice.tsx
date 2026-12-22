import { useEffect, useState } from "react";
import { Button } from "@/elements/ui/button";
import { SessionRefreshError } from "../api/businessAccessApi";

/** Recovery stays on the requested business route. Only the user initiates another request. */
export function SessionRefreshNotice({ error, onRetry }: { error: SessionRefreshError; onRetry: () => void }) {
  const { retryAt } = error;
  const [now, setNow] = useState(Date.now);
  const seconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const waiting = seconds > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const limited = error.kind === "rate-limited";
  const message = limited
    ? (retryAt ? "Puedes reintentar cuando termine la espera indicada por el servicio." : "El servicio pide que esperes un momento antes de reintentar.")
    : "Revisa tu conexión e inténtalo de nuevo.";
  return <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-5">
    <h1 className="text-xl font-semibold">{limited ? "Espera para renovar tu sesión" : "No pudimos conectar con el servicio"}</h1>
    <p>{message}</p>
    <Button variant="primary" disabled={waiting} onClick={onRetry}>
      {waiting ? `Reintentar en ${seconds} ${seconds === 1 ? "segundo" : "segundos"}` : "Reintentar"}
    </Button>
  </main>;
}
