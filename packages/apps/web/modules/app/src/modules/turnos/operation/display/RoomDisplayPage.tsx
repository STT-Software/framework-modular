import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import {
  ArrowRightIcon,
  BanknotesIcon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  MegaphoneIcon,
  QueueListIcon,
  TicketIcon,
} from "@heroicons/react/24/outline";
import { NectoLogo } from "@/brand/NectoLogo";
import Card from "@/elements/ui/card/Card";
import { uiStore } from "@/stores";
import { PageMeta } from "@/shell/meta";
import type { RoomCall, RoomScreen } from "../types";
import { historyPage } from "./room";
import { RoomControls } from "./RoomControls";
import { CallArtwork, Equalizer, WallClock } from "./RoomArtwork";
import { useRoomDisplay } from "./useRoomDisplay";
import { useCallSound } from "./useCallSound";
import "./room-display.css";

function QueueBadge({ name }: { name: string }) {
  const cash = /\bcaja\b/i.test(name);
  const Icon = cash ? BanknotesIcon : /asesor/i.test(name) ? ChatBubbleLeftRightIcon : TicketIcon;
  return (
    <span className={cash ? "badge cash" : "badge advice"}>
      <Icon aria-hidden="true" />
      <span>{name}</span>
    </span>
  );
}

function RecentCalls({ calls, active }: { calls: RoomCall[]; active: boolean }) {
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!active || calls.length <= 4) return;
    const timer = window.setInterval(() => setPage((p) => p + 1), 8000);
    return () => window.clearInterval(timer);
  }, [active, calls.length]);
  return calls.length ? (
    <ol>
      {historyPage(calls, page).map((call) => (
        <li className="past" key={call.ticketId}>
          <strong>{call.code}</strong>
          <span>{call.queueName}</span>
        </li>
      ))}
    </ol>
  ) : (
    <p className="empty-copy">Todavía no hay llamados anteriores.</p>
  );
}

interface BoardProps {
  screen: RoomScreen;
  sound: ReturnType<typeof useCallSound>;
  night: boolean;
  hideNames: boolean;
  toggleNames: () => void;
}

function Board({ screen, sound, night, hideNames, toggleNames }: BoardProps) {
  const [active, setActive] = useState(!document.hidden);
  useEffect(() => {
    const sync = () => setActive(!document.hidden);
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  const { business, settings, upcoming, calls, current } = screen;
  const callKey = current ? `${current.ticketId}:${current.calledAt}:${current.recallCount}` : "idle";
  return (
    <div className={`nt-room ${night ? "night" : ""} ${active ? "running" : ""}`}>
      <header className="mast">
        <div className="brand">
          <NectoLogo width={161} height={23} />
          <span className="rule" />
          <h1>{screen.queue ? `${screen.queue.name} · ${business.name}` : business.name}</h1>
        </div>
        <div className="tools">
          <WallClock zone={business.timezone} active={active} />
          <span className="rule" />
          <RoomControls screen={screen} sound={sound} hideNames={hideNames} toggleNames={toggleNames} />
        </div>
      </header>
      <main>
        <section className="ticket" aria-label="Turno actual" aria-live="polite" aria-atomic="true">
          <CallArtwork turn={callKey} night={night} />
          <div className="focus" key={callKey}>
            <h2>
              {current && <Equalizer />}
              {current ? (current.recallCount > 0 ? "Nuevo llamado" : "Llamando ahora") : "En espera"}
            </h2>
            <strong className={current && current.code.length > 7 ? "number long-code" : "number"}>{current?.code ?? "—"}</strong>
            {!hideNames && current?.customer && <span className="guest">{current.customer}</span>}
          </div>
          <div className="stub">
            <div className="destination" key={callKey}>
              {current ? (
                <>
                  <span className="go">
                    <ArrowRightIcon strokeWidth={2.3} />
                  </span>
                  <span>
                    Dirígete a <b>{current.queueName}</b>
                  </span>
                </>
              ) : (
                "Espera el próximo llamado"
              )}
            </div>
          </div>
        </section>
        <section aria-label="Próximos turnos" className="upcoming">
          <Card className="surface">
            <h2>
              <QueueListIcon />
              Próximos turnos
            </h2>
            {upcoming.length ? (
              <ol>
                {upcoming.map((item) => (
                  <li className="line" key={item.ticketId}>
                    <strong>{item.code}</strong>
                    <QueueBadge name={item.queueName} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty-copy">No hay turnos en espera.</p>
            )}
          </Card>
        </section>
        <section aria-label="Últimos llamados" className="history">
          <Card className="surface">
            <h2>
              <ClockIcon />{" "}
              <span>
                Últimos <br />
                llamados
              </span>
            </h2>
            <RecentCalls key={calls[0]?.calledAt} calls={calls} active={active} />
          </Card>
        </section>
      </main>
      <footer>
        <div className="message">
          <MegaphoneIcon />
          <span>{settings.message || "Cuando aparezca tu turno, acércate al punto indicado en la pantalla."}</span>
        </div>
      </footer>
    </div>
  );
}

const Display = observer(({ businessId, queueId }: { businessId: string; queueId?: string }) => {
  const state = useRoomDisplay(businessId, queueId);
  const sound = useCallSound(typeof state === "string" ? null : state);
  const [hideNames, setHideNames] = useState(false);
  const night = uiStore.isDarkMode;
  if (typeof state !== "string" && state.available && state.settings.enabled) {
    return (
      <>
        <PageMeta
          title={state.queue ? `${state.queue.name} · Pantalla de sala | Necto` : "Pantalla de sala | Necto"}
          description="Turnos y llamados de la sala de espera."
        />
        <Board screen={state} sound={sound} night={night} hideNames={hideNames} toggleNames={() => setHideNames((v) => !v)} />
      </>
    );
  }
  return (
    <main className={`nt-room room-status ${night ? "night" : ""}`} role="status">
      <NectoLogo width={161} height={23} />
      {state === "loading" ? (
        <div className="room-skeleton" aria-label="Cargando pantalla de sala" />
      ) : state === "denied" ? (
        <>
          <h1>Se necesita una sesión de administrador.</h1>
          <Link to="/business/access">Volver al acceso</Link>
        </>
      ) : state === "offline" ? (
        <h1>Se perdió la conexión. Intentando reconectar…</h1>
      ) : !state.settings.enabled ? (
        <h1>La pantalla de sala está apagada.</h1>
      ) : (
        <h1>Esta pantalla ya no está disponible. Abre la pantalla vigente desde Turnos.</h1>
      )}
    </main>
  );
});

export default function RoomDisplayPage() {
  const { businessId = "" } = useParams();
  const [params] = useSearchParams();
  const queueId = params.get("queueId") ?? undefined;
  return <Display key={JSON.stringify([businessId, queueId])} businessId={businessId} queueId={queueId} />;
}
