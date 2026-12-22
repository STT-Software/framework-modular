import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { ArrowPathIcon, ClockIcon, UsersIcon } from "@heroicons/react/24/outline";
import { NectoLogo } from "@/brand/NectoLogo";
import { Button } from "@/elements/ui/button";
import { PageMeta } from "@/shell/meta";
import { readTracking, type CustomerTracking } from "../api/publicTrackingApi";
import type { TrackingSnapshot } from "../operation/types";
import "../styles/public-tracking.css";

const status = {
  attending: ["¡Es tu turno!", "Acércate al punto de atención."],
  completed: ["Atención finalizada", "Gracias por tu visita."],
  cancelled: ["Turno cancelado", "Si necesitas otro turno, consulta con el equipo."],
  "no-show": ["Ausencia registrada", "Si ya estás aquí, consulta con el equipo."],
};

function position(s: TrackingSnapshot) {
  if (s.status !== "waiting") return status[s.status];
  if (s.ahead === null) return ["Actualizando la fila", "Estamos consultando tu posición."];
  const title = s.ahead === 0 ? "Eres la siguiente persona" :
    s.ahead === 1 ? "Tienes una persona por delante" : `Tienes ${s.ahead} personas por delante`;
  return [title, s.serving.length ? "Ahora atendemos " + s.serving.join(", ") + "." : "En este momento no hay turnos en atención."];
}

function Tracker({ token }: { token: string }) {
  const [data, setData] = useState<CustomerTracking | null>();
  const [error, setError] = useState(false);
  const [updated, setUpdated] = useState<Date>();
  const [busy, setBusy] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const controller = new AbortController();
    const read = async () => {
      let repeat = true;
      const timeout = window.setTimeout(() => controller.abort(), 12000);
      try {
        const result = await readTracking(token, controller.signal);
        if (cancelled) return;
        setData(result);
        setError(false);
        setUpdated(new Date());
        repeat = result?.snapshot.status === "waiting" || result?.snapshot.status === "attending";
      } catch {
        if (!cancelled) setError(true);
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) {
          setBusy(false);
          if (repeat) timer = window.setTimeout(() => setRefresh(value => value + 1), 15000);
        }
      }
    };
    void read();
    return () => { cancelled = true; controller.abort(); window.clearTimeout(timer); };
  }, [token, refresh]);
  const retry = <Button variant="outline" size="sm" disabled={busy} startIcon={<ArrowPathIcon width={16} />}
    onClick={() => { setBusy(true); setRefresh(value => value + 1); }}>{busy ? "Actualizando…" : "Actualizar"}</Button>;
  if (!data) return <section className="nt-public-notice" role="status">
    <h1>{data === null ? "Enlace no disponible" : error ? "No pudimos consultar tu turno" : "Consultando tu turno…"}</h1>
    {data === null ? <p>El enlace puede haber vencido. Pide uno nuevo al negocio.</p> : error && retry}
  </section>;

  const s = data.snapshot;
  const [title, subtitle] = position(s);
  const open = s.status === "waiting" || s.status === "attending";
  return (
    <article className="nt-public-pass" data-state={s.status}>
      <header>
        <p>{data.businessName}</p>
        <h1>{s.queue}</h1>
        <span>Tu turno</span>
        <strong>{s.code}</strong>
      </header>
      <div className="nt-public-body" aria-live="polite">
        <h2 key={title}>{title}</h2>
        <p>{subtitle}</p>
        {s.status === "waiting" && s.ahead !== null && <>
          <dl>
            <div><dt><UsersIcon />Posición</dt><dd>{s.ahead + 1}</dd></div>
            <div><dt><ClockIcon />Espera aprox.</dt><dd>{s.estimatedMinutes === null ? "Por definir" : s.estimatedMinutes + " min"}</dd></div>
          </dl>
          <p>{s.serving.length ? "El tiempo puede cambiar según avance la fila." : "La espera se estima desde que empiece la atención."}</p>
        </>}
      </div>
      {open && <footer>
        <span>{error ? "Sin conexión. Mostramos el último dato disponible." :
          "Actualizado a las " + updated?.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</span>
        {retry}
      </footer>}
    </article>
  );
}

export default function PublicTrackingPage() {
  // The fragment is never sent to the web server as part of the page URL.
  const token = useLocation().hash.slice(1);
  return <main className="nt-public-tracking">
    <PageMeta title="Necto · Mi turno" description="Consulta el avance de tu turno." />
    <NectoLogo width={146} height={21} />
    <Tracker key={token} token={token} />
    <small>Este enlace es privado. Compártelo solo con quien vaya a usar el turno.</small>
  </main>;
}
