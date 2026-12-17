import { memo, useEffect, useMemo, useState } from "react";
import { CalendarDaysIcon } from "@heroicons/react/24/outline";
import InteractiveDotGrid from "@/brand/InteractiveDotGrid";
import { DecorativeCircles } from "@/brand/DecorativeCircles";

export function WallClock({ zone, active }: { zone: string; active: boolean }) {
  const dateFormat = useMemo(() => new Intl.DateTimeFormat("es-CO", { timeZone: zone, weekday: "long", day: "numeric", month: "long" }), [zone]);
  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat("es-CO", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    [zone],
  );
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return (
    <div className="clock">
      <span className="date">
        <CalendarDaysIcon />
        <span>{dateFormat.format(now)}</span>
      </span>
      <time dateTime={now.toISOString()}>
        {timeFormat.format(now)}
        <small>{String(now.getSeconds()).padStart(2, "0")}</small>
      </time>
    </div>
  );
}

// The canvas listens to the ticket itself. Only the two corner rings replay on a call.
const LoginGrid = memo(function LoginGrid() {
  return (
    <InteractiveDotGrid
      className="login-grid"
      dotGap={24}
      baseRadius={1.25}
      baseAlpha={0.115}
      activeRadius={2.7}
      glowDistance={140}
      activeAlpha={0.82}
    />
  );
});
export function CallArtwork({ turn, night }: { turn: string; night: boolean }) {
  return (
    <>
      {!night && <LoginGrid />}
      <div className="login-rings" key={turn} aria-hidden="true">
        <DecorativeCircles variant="brand" className="brand-corners" />
      </div>
    </>
  );
}
export function Equalizer() {
  return (
    <span className="signal" aria-hidden="true">
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <i key={n} />
      ))}
    </span>
  );
}
