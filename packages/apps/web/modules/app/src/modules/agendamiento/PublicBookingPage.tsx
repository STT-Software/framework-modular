import { observer } from "mobx-react-lite";
import { useEffect, useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Input } from "@/elements/form/input";
import { Button } from "@/elements/ui/button";
import { ThemeIconButton } from "@/shell";
import { PageMeta } from "@/shell/meta";
import { DAYS, MODALITIES } from "./configuration";
import { PublicBookingStore } from "./publicBooking.store";
import "./public-booking.css";

const dateLabel = (date: string) => new Date(date + "T00:00:00Z").toLocaleDateString("es", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

function CalendarArt() {
  return <svg className="pb-calendar" viewBox="0 0 84 76" fill="none" aria-hidden="true">
    <rect x="19" y="8" width="61" height="58" rx="13" fill="#97D6DF" transform="rotate(8 19 8)" />
    <g transform="rotate(-8 34 38)">
      <rect x="5" y="10" width="61" height="57" rx="11" fill="#190088" />
      <path d="M5 29h61v-8q0-11-11-11H16Q5 10 5 21Z" fill="#FF3F1A" />
      <path d="M20 5v12M51 5v12" stroke="#190088" strokeWidth="6" strokeLinecap="round" />
      <path d="m23 46 8 8 17-17" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>;
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return <h2><span>{number}</span>{children}</h2>;
}

const Schedule = observer(({ store }: { store: PublicBookingStore }) => {
  const { calendar, professional, date, times, time } = store;
  if (!calendar) return null;
  return <section className="pb-card">
    <Step number={1}>Elige un profesional</Step>
    <div className="pb-people" role="radiogroup" aria-label="Profesional">
      {calendar.professionals.map(person => (
        <label key={person.id} className="pb-option">
          <input type="radio" name="professional" value={person.id} checked={person.id === store.professionalId}
            onChange={() => void store.choose(person.id, date)} />
          <span>
            <b aria-hidden="true">{person.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}</b>
            <span><strong>{person.name}</strong><small>{person.specialty}</small></span>
          </span>
        </label>
      ))}
    </div>
    <hr />
    <Step number={2}>Selecciona fecha y hora</Step>
    <div className="pb-date">
      <div>
        <label htmlFor="pb-date">Fecha de la cita</label>
        <Input id="pb-date" type="date" value={date} min={store.today} required
          onChange={event => void store.choose(store.professionalId, event.target.value)} />
      </div>
      <p>Días de atención<br /><strong>{professional?.days.map(day => DAYS[day].slice(0, 3)).join(" · ")}</strong></p>
    </div>
    {store.restoring && <p role="status">
      Hay una solicitud por verificar para las <strong>{time}</strong>. Vuelve a escribir los mismos datos y pulsa «Reservar cita» para recuperar el comprobante.
    </p>}
    <h3>Horarios disponibles</h3>
    <div aria-live="polite" aria-busy={store.loadingSlots}>
      {store.loadingSlots ? <SkeletonGroup label="Consultando disponibilidad"><Skeleton height={96} radius={12} /></SkeletonGroup>
        : store.slotsError ? <div role="alert">{store.slotsError} <Button variant="outline" type="button" onClick={store.refreshSlots}>Reintentar</Button></div>
        : !date || date < store.today ? <p>Elige una fecha a partir de hoy.</p>
        : !times.length && store.restoring ? <p>No hay otros horarios disponibles.</p>
        : !times.length ? <p>No hay horarios disponibles para este día. Prueba otra fecha o profesional.</p>
        : <div className="pb-times" role="radiogroup" aria-label="Hora de la cita">
          {times.map(value => <label key={value} className="pb-option">
            <input type="radio" name="time" value={value} checked={value === time} onChange={() => store.selectTime(value)} />
            <span>{value}</span>
          </label>)}
        </div>}
    </div>
  </section>;
});

const ClientDetails = observer(({ store }: { store: PublicBookingStore }) => {
  const { fields, modality, calendar } = store;
  const { error } = store;
  useEffect(() => {
    if (error) document.getElementById("pb-error")?.focus();
  }, [error]);
  return <section className="pb-card pb-details">
    <Step number={3}>Completa tus datos</Step>
    <div>
      <label htmlFor="pb-name">Nombre completo</label>
      <Input id="pb-name" name="clientName" autoComplete="name" required maxLength={120} value={fields.clientName}
        placeholder="Tu nombre y apellido" onChange={e => store.update("clientName", e.target.value)} />
    </div>
    <div>
      <label htmlFor="pb-phone">Teléfono</label>
      <Input id="pb-phone" type="tel" name="clientPhone" autoComplete="tel" required maxLength={24} value={fields.clientPhone}
        placeholder="Número de contacto" onChange={e => store.update("clientPhone", e.target.value)} />
    </div>
    <div>
      <label htmlFor="pb-service">Servicio o motivo</label>
      <Input id="pb-service" name="service" required maxLength={120} value={fields.service}
        placeholder="¿Qué servicio necesitas?" onChange={e => store.update("service", e.target.value)} />
    </div>
    <div>
      <h3>Modalidad</h3>
      {calendar?.rules.modality === "both" ? <div className="pb-modalities" role="radiogroup" aria-label="Modalidad">
        {(["in_person", "virtual"] as const).map(value => <label key={value} className="pb-option">
          <input type="radio" name="modality" value={value} checked={modality === value} onChange={() => store.selectModality(value)} />
          <span>{MODALITIES[value]}</span>
        </label>)}
      </div> : <p>{MODALITIES[modality]}</p>}
    </div>
    <div>
      <label htmlFor="pb-notes">Notas <small>(opcional)</small></label>
      <textarea id="pb-notes" rows={2} maxLength={500} value={fields.notes} placeholder="Algo que quieras añadir"
        onChange={e => store.update("notes", e.target.value)} />
    </div>
    {error && <p role="alert" tabIndex={-1} id="pb-error">{error}</p>}
    <div>
      <p className="pb-selection" role="status">{store.time ? `${dateLabel(store.date)} · ${store.time} · ${store.professional?.name}` : "Selecciona un horario para continuar."}</p>
      <Button className="pb-primary" type="submit" disabled={!store.canSubmit} loading={store.sending}>
        {store.sending ? "Reservando…" : "Reservar cita"}
      </Button>
    </div>
  </section>;
});

const Booking = observer(({ store }: { store: PublicBookingStore }) => {
  const { calendar, phase, receipt } = store;
  useEffect(() => {
    if (phase === "success" || phase === "ready") document.getElementById("pb-title")?.focus({ preventScroll: true });
    if (phase === "success") window.scrollTo(0, 0);
  }, [phase]);

  if (phase === "loading") return <SkeletonGroup className="pb-card sk-stack" label="Cargando agenda">
    <Skeleton width="45%" height={42} /><Skeleton height={114} /><Skeleton height={264} />
  </SkeletonGroup>;
  if (!calendar || phase === "unavailable" || phase === "error") return (
    <section className="pb-card pb-message" role="status">
      <CalendarArt />
      <h1>{phase === "unavailable" ? "Reservas no disponibles" : "No pudimos abrir la agenda"}</h1>
      <p>{phase === "unavailable" ? "Este negocio no tiene una agenda pública disponible. Verifica el enlace con el negocio." : store.error}</p>
      {phase === "error" && <Button onClick={store.load}>Reintentar</Button>}
    </section>
  );
  if (receipt) return <section className="pb-card pb-message">
    <CalendarArt />
    <h1 id="pb-title" tabIndex={-1}>Recibimos tu reserva</h1>
    <strong className="pb-status">Pendiente de confirmación al recibir la solicitud</strong>
    <dl>
      <div><dt>Negocio</dt><dd>{calendar.businessName}</dd></div>
      <div><dt>Profesional</dt><dd>{receipt.professionalName}</dd></div>
      <div><dt>Servicio</dt><dd>{receipt.service}</dd></div>
      <div><dt>Fecha</dt><dd>{dateLabel(receipt.date)}</dd></div>
      <div><dt>Hora</dt><dd>{receipt.time} · {receipt.timezone}</dd></div>
      <div><dt>Duración</dt><dd>{receipt.durationMinutes} minutos</dd></div>
      <div><dt>Modalidad</dt><dd>{MODALITIES[receipt.modality]}</dd></div>
    </dl>
    <Button className="pb-primary" onClick={store.load}>Agendar otra cita</Button>
  </section>;
  return <>
    <div className="pb-intro">
      <CalendarArt />
      <div>
        <strong>{calendar.businessName}</strong>
        <h1 id="pb-title" tabIndex={-1}>Reserva tu cita</h1>
        <p>{calendar.rules.durationMinutes} minutos · Horarios de {calendar.timezone}</p>
      </div>
    </div>
    <form onSubmit={event => { event.preventDefault(); void store.submit(); }}>
      <fieldset className="pb-columns" disabled={store.sending}>
        <Schedule store={store} />
        <ClientDetails store={store} />
      </fieldset>
    </form>
  </>;
});

export default function PublicBookingPage() {
  const { businessId = "" } = useParams();
  const store = useMemo(() => new PublicBookingStore(businessId), [businessId]);
  useEffect(() => { void store.load(); }, [store]);
  return <div className="pb-page">
    <PageMeta title="Reservar cita | Necto" />
    <header><NectoLogo width={161} height={23} /><ThemeIconButton className="pb-theme" /></header>
    <main><Booking store={store} /></main>
    <footer><nav aria-label="Enlaces legales">
      <Link to="/terminos">Términos</Link><Link to="/privacidad">Privacidad</Link><Link to="/cookies">Cookies</Link>
    </nav></footer>
  </div>;
}
