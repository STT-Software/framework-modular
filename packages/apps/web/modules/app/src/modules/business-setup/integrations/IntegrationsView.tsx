import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowPathIcon, ArrowRightIcon, ArrowUpRightIcon, BeakerIcon, BellIcon,
  ChatBubbleOvalLeftEllipsisIcon, CheckCircleIcon, ClockIcon, LinkIcon, PencilSquareIcon, PhoneIcon,
} from "@heroicons/react/24/outline";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Select } from "@/elements/form/select";
import { Breadcrumb } from "@/elements/ui/breadcrumb";
import { Button } from "@/elements/ui/button";
import { ModuleIcon } from "../components/ModuleIcon";
import { integrationsPath, whatsAppSetupPath } from "../public";
import { CloudTestPanel } from "./CloudTestPanel";
import { eventLabels, MessagePreview } from "./MessagePreview";
import { MessagingPermissionsPanel } from "./MessagingPermissionsPanel";
import { PendingRepliesPanel } from "./PendingRepliesPanel";
import { WelcomeMenuPanel } from "./WelcomeMenuPanel";
import { WhatsAppDialog, type DialogState } from "./WhatsAppDialog";
import { useWhatsAppSettings } from "./useWhatsAppSettings";
import type { EventId, WhatsAppAction, WhatsAppSettings } from "./whatsapp";
import "./integrations.css";

interface ViewProps {
  businessId: string;
  whatsApp: boolean;
  timezone: string;
}

function Logo() {
  return <span className="wa-logo"><img src="/images/support/whatsapp.png" alt="" /></span>;
}

function Status({ settings }: { settings: WhatsAppSettings }) {
  const connected = settings.status === "demo-connected";
  return (
    <span className="wa-status" data-connected={connected}>
      {connected ? "Demo conectada" : "Sin conexión"}
    </span>
  );
}

function Directory({ settings }: { settings: WhatsAppSettings }) {
  const event = settings.demoAvailable && settings.events[0];
  return (
    <Link className="wa-card wa-directory" to={whatsAppSetupPath(settings.businessId)}>
      <div>
        <div className="wa-actions"><Logo /><h2>WhatsApp</h2><Status settings={settings} /></div>
        <p>{settings.demoAvailable
            ? `Prueba la línea comercial, las plantillas y los avisos de ${settings.businessName} con datos ficticios.`
            : "Revisa cómo preparar tu línea comercial y las opciones de WhatsApp disponibles."}</p>
        <strong>Configurar WhatsApp <ArrowRightIcon aria-hidden="true" /></strong>
      </div>
      {event && <div aria-hidden="true"><MessagePreview businessName={settings.businessName} event={event} /></div>}
    </Link>
  );
}

export default function IntegrationsView({ businessId, whatsApp, timezone }: ViewProps) {
  const { settings, loading, error, reload, saving, execute } = useWhatsAppSettings(businessId);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [whatsApp]);

  return (
    <div className="wa-view">
      <Breadcrumb className="wa-breadcrumb" separator="chevron" items={[
        { label: "Configuración", href: `/business/setup/${encodeURIComponent(businessId)}` },
        { label: "Integraciones", href: integrationsPath(businessId) },
        ...(whatsApp ? [{ label: "WhatsApp" }] : []),
      ]} />
      <header className="wa-heading">
        {whatsApp && <Logo />}
        <div>
          <h1 ref={heading} tabIndex={-1}>{whatsApp ? "WhatsApp" : "Integraciones"}</h1>
          <p>{whatsApp ? "Gestiona las respuestas, las pruebas y los avisos de este negocio." : "Administra los canales de comunicación de tu negocio."}</p>
        </div>
      </header>
      {whatsApp && <PendingRepliesPanel key={businessId} businessId={businessId} dates={dateFormatter(timezone)} />}
      {whatsApp && <CloudTestPanel businessId={businessId} dates={dateFormatter(timezone)} />}
      {whatsApp && <WelcomeMenuPanel key={`menu-${businessId}`} businessId={businessId} />}
      {whatsApp && <MessagingPermissionsPanel key={`permissions-${businessId}`} businessId={businessId} dates={dateFormatter(timezone)} />}
      {loading && <SkeletonGroup label="Cargando WhatsApp"><Skeleton height={245} radius={18} /></SkeletonGroup>}
      {!settings && error && (
        <div className="wa-card">
          <p className="wa-error" role="alert">{error}</p>
          <div className="wa-actions">
            <Button variant="outline" className="bs-btn-secondary" onClick={reload}>Volver a cargar</Button>
            <Link className="wa-link" to="/business/access">Ir al acceso</Link>
          </div>
        </div>
      )}
      {settings && (!whatsApp ? <Directory settings={settings} /> : (
        <WhatsAppPanel settings={settings} timezone={timezone} saving={saving} error={error} execute={execute} />
      ))}
    </div>
  );
}

const activity: Record<WhatsAppAction["action"], string> = {
  connect: "Línea de prueba conectada",
  reconnect: "Línea de prueba reconectada",
  check: "Conexión de prueba comprobada",
  disconnect: "Línea de prueba desconectada",
  test: "Prueba simulada",
  "save-event": "Configuración guardada",
};

function dateFormatter(timeZone: string) {
  const options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };
  try {
    return new Intl.DateTimeFormat("es-CO", { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat("es-CO", { ...options, timeZone: "UTC" });
  }
}

function History({ entries, dates }: { entries: WhatsAppSettings["history"]; dates: Intl.DateTimeFormat }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="wa-card">
      <div className="wa-row">
        <h2><ClockIcon aria-hidden="true" />Historial</h2>
        {entries.length > 3 && (
          <button type="button" className="wa-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Ver menos" : `Ver todo (${entries.length})`}
          </button>
        )}
      </div>
      {!entries.length && <p>Aquí verás las conexiones, los cambios y las pruebas de este negocio.</p>}
      <ol className="wa-history">
        {entries.slice(0, expanded ? entries.length : 3).map((entry, index) => (
          <li key={`${entry.at}-${index}`}>
            <span>{activity[entry.action]}{entry.eventId && ` · ${eventLabels[entry.eventId]}`}</span>
            <time dateTime={entry.at}>{dates.format(new Date(entry.at))}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}

interface PanelProps {
  timezone: string;
  settings: WhatsAppSettings;
  saving: boolean;
  error: string | null;
  execute: (input: WhatsAppAction) => Promise<boolean>;
}

function WhatsAppPanel({ settings, timezone, saving, error, execute }: PanelProps) {
  const [selected, setSelected] = useState<EventId>();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [notice, setNotice] = useState("");
  const trigger = useRef<HTMLElement | null>(null);
  const lineHeading = useRef<HTMLHeadingElement>(null);
  const { businessName, line, events, lastCheckedAt, demoAvailable } = settings;
  const connected = settings.status === "demo-connected";
  const event = events.find((item) => item.id === selected) ?? events[0];
  const dates = dateFormatter(timezone);

  function openDialog(next: DialogState) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNotice("");
    setDialog(next);
  }

  useEffect(() => {
    if (dialog || !trigger.current) return;
    // Connecting or disconnecting can remove the button that opened the dialog.
    const target = trigger.current.isConnected ? trigger.current : lineHeading.current;
    trigger.current = null;
    target?.focus();
  }, [dialog]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 4200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function run(input: WhatsAppAction) {
    setNotice("");
    if (!await execute(input)) return;
    setDialog(null);
    if ("eventId" in input) setSelected(input.eventId);
    setNotice(activity[input.action] + ("eventId" in input ? ` · ${eventLabels[input.eventId]}` : ""));
  }

  return (
    <>
      <div className="wa-mode">
        <BeakerIcon aria-hidden="true" />
        {demoAvailable ? (
          <p><strong>Modo de prueba.</strong> La simulación usa una línea ficticia. Sus acciones no se conectan a Meta ni envían mensajes reales.</p>
        ) : (
          <p><strong>Simulación desactivada.</strong> Puedes revisar tus líneas en{" "}
            <a href="https://business.facebook.com/latest/whatsapp_manager/phone-numbers/" target="_blank" rel="noopener noreferrer">
              WhatsApp Manager <ArrowUpRightIcon aria-hidden="true" />
            </a>.
          </p>
        )}
      </div>
      {!dialog && error && <p role="alert" className="wa-error">{error}</p>}
      <div className="wa-grid">
        <div className="wa-column">
          <section className="wa-card">
            <div className="wa-row">
              <h2 tabIndex={-1} ref={lineHeading}><PhoneIcon aria-hidden="true" />Línea comercial</h2>
              <Status settings={settings} />
            </div>
            <dl className="wa-details">
              <div><dt>Nombre visible</dt><dd>{line?.displayName ?? "Sin asignar"}</dd></div>
              <div><dt>Número de WhatsApp</dt><dd>{line?.phone ?? "Sin vincular"}</dd></div>
              <div><dt>Última comprobación</dt><dd>{lastCheckedAt ? dates.format(new Date(lastCheckedAt)) : "Sin comprobar"}</dd></div>
            </dl>
            {demoAvailable && (
              <div className="wa-actions">
                {connected ? (
                  <>
                    <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={saving}
                      startIcon={<ArrowPathIcon aria-hidden="true" />} onClick={() => void run({ action: "check" })}>
                      Comprobar
                    </Button>
                    <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={saving}
                      onClick={() => openDialog({ action: "reconnect" })}>Reconectar</Button>
                    <Button variant="ghost" className="bs-btn-ghost-danger" disabled={saving}
                      onClick={() => openDialog({ action: "disconnect" })}>Desconectar</Button>
                  </>
                ) : (
                  <Button className="wa-primary" startIcon={<LinkIcon aria-hidden="true" />} disabled={saving}
                    onClick={() => openDialog({ action: lastCheckedAt ? "reconnect" : "connect" })}>
                    {lastCheckedAt ? "Reconectar" : "Conectar WhatsApp"}
                  </Button>
                )}
              </div>
            )}
          </section>
          {demoAvailable && (
            <section className="wa-card">
              <h2><BellIcon aria-hidden="true" />Avisos y plantillas</h2>
              {!event ? <p>Activa Turnos o Pedidos en el negocio para configurar sus avisos.</p> : (
                <>
                  <p>{connected ? "Elige qué eventos tendrán un aviso y personaliza sus mensajes." : "Puedes preparar los avisos. Quedan en pausa hasta que conectes la línea."}</p>
                  <ul className="wa-events">
                    {events.map((item) => (
                      <li key={item.id}>
                        <ModuleIcon id={item.id.startsWith("turn-") ? "turnos" : "pedidos"} />
                        <div><strong>{eventLabels[item.id]}</strong><small>{item.templateName}</small></div>
                        <button type="button" className="wa-edit" title="Editar plantilla" aria-label={`Editar plantilla de ${eventLabels[item.id]}`}
                          disabled={saving} onClick={() => openDialog({ action: "edit", event: item })}>
                          <PencilSquareIcon aria-hidden="true" />
                        </button>
                        <button type="button" role="switch" className="wa-switch" aria-label={`Aviso de ${eventLabels[item.id]}`}
                          aria-checked={item.enabled} disabled={saving}
                          onClick={() => void run({ action: "save-event", eventId: item.id, enabled: !item.enabled, text: item.text })} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
        {demoAvailable && (
          <div className="wa-column">
            {event && (
              <section className="wa-card wa-preview">
                <h2><ChatBubbleOvalLeftEllipsisIcon aria-hidden="true" />Vista previa</h2>
                <Select options={events.map(({ id }) => ({ value: id, label: eventLabels[id] }))}
                  key={settings.version} defaultValue={event.id} aria-label="Evento de prueba" placeholder="Elige un evento"
                  onChange={(value) => setSelected(value as EventId)} disabled={saving} />
                <MessagePreview event={event} businessName={businessName} />
                <Button variant="outline" className="bs-btn-secondary" disabled={saving || !connected}
                  startIcon={<BeakerIcon aria-hidden="true" />} onClick={() => void run({ action: "test", eventId: event.id })}>
                  Simular prueba
                </Button>
                <p>{connected ? "La prueba se registra en el historial aunque el aviso esté desactivado." : "Conecta la línea para simular una prueba."}</p>
              </section>
            )}
            <History entries={settings.history} dates={dates} />
          </div>
        )}
      </div>
      <div role="status" className="wa-feedback">{notice && <><CheckCircleIcon aria-hidden="true" />{notice}</>}</div>
      {dialog && <WhatsAppDialog dialog={dialog} saving={saving} error={error} businessName={businessName}
        onClose={() => setDialog(null)} onSubmit={(input) => void run(input)} />}
    </>
  );
}
