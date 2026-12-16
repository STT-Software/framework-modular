import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronLeftIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Alert } from "@/elements/ui/alert";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Select } from "@/elements/form/select";
import { Button } from "@/elements/ui/button";
import { SOURCE_OPTIONS } from "@/modules/onboarding";
import { Avatar, Badge, CaseRow, IconButton, StageBadge, StatusBadge } from "./DashboardElements";
import { businessActionLabels, caseLabel, caseTypes, dateLabel, historyLabel } from "./dashboardModel";
import type { CaseType, ClientSummary, NewCase, SupportCase } from "./internalApi";

export type DrawerView =
  | { type: "client" | "new"; clientId: string }
  | { type: "case"; caseId: string; fromClient?: string };

const caseTypeOptions = Object.entries(caseTypes).map(([value, label]) => ({ value, label }));
const sourceLabels = new Map<string, string>(SOURCE_OPTIONS.map(option => [option.id, option.label]));
const maxSubject = 80;
const maxNote = 400;

function ClientDetails({ client, cases, onCase, onNew }: {
  client: ClientSummary;
  cases: SupportCase[];
  onCase: (item: SupportCase) => void;
  onNew: () => void;
}) {
  const origin = client.sources.map(source => {
    const label = sourceLabels.get(source) ?? source;
    return source === "other" && client.sourceOther ? `${label} (${client.sourceOther})` : label;
  }).join(", ");

  return (
    <>
      <div className="ni-detail-person"><Avatar name={client.username} /><div><h3>{client.username}</h3><p>{client.email}</p><StageBadge client={client} /></div></div>
      <dl className="ni-detail-facts">
        <div><dt>Registro</dt><dd><time dateTime={client.createdAt}>{dateLabel(client.createdAt)}</time></dd></div>
        <div><dt>Onboarding</dt><dd>{client.onboardingCompleted ? "Completo" : "Pendiente"}</dd></div>
        <div><dt>Cómo conoció Necto</dt><dd>{origin || "Sin indicar"}</dd></div>
      </dl>
      <section className="ni-profile-support" aria-label="Soporte de cuenta">
        <h3>Soporte de cuenta</h3>
        <Button size="sm" className="ni-primary" startIcon={<PlusIcon aria-hidden="true" className="size-4" />} onClick={onNew}>Nuevo caso</Button>
        {cases.length ? <ul className="ni-list">{cases.map(item => <CaseRow key={item.id} item={item} onOpen={() => onCase(item)} />)}</ul> : <p>Esta cuenta todavía no tiene casos de soporte.</p>}
      </section>
      <section aria-label="Negocios de la cuenta">
        <h3>Negocios ({client.businesses.length})</h3>
        {client.businesses.length ? client.businesses.map(business => (
          <article className="ni-business" key={business.id}>
            <header><div><h4>{business.name}</h4><p>{business.category}</p></div><Badge tone={business.active ? "green" : "neutral"}>{business.active ? "Activo" : "Pausado"}</Badge></header>
            <ul>
              <li><span>Configuración base</span><Badge tone={business.baseReady ? "green" : "amber"}>{business.baseReady ? "Lista" : "Pendiente"}</Badge></li>
              {business.modules.map(module => <li key={module.id}><span>{module.name}</span><Badge tone={module.ready ? "green" : "amber"}>{module.ready ? "Listo" : "Pendiente"}</Badge></li>)}
            </ul>
          </article>
        )) : <p className="ni-detail-empty">Esta cuenta todavía no tiene negocios registrados.</p>}
      </section>
    </>
  );
}

function NoteInput({ id, note, setNote }: { id: string; note: string; setNote: (value: string) => void }) {
  return <div><Label htmlFor={id}>Nota interna</Label><textarea id={id} placeholder="Registra el contexto del caso" value={note} onChange={event => setNote(event.target.value)} required maxLength={maxNote} /></div>;
}

function NewCaseForm({ client, busy, onCreate }: { client: ClientSummary; busy: boolean; onCreate: (body: NewCase) => void }) {
  const [type, setType] = useState<CaseType>("general");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!subject.trim() || !note.trim()) return;
    onCreate({ clientId: client.id, type, subject: subject.trim(), note: note.trim() });
  }

  return (
    <>
      <div className="ni-case-heading"><h3>{client.username}</h3><p>{client.email}</p></div>
      <form className="ni-support-form" onSubmit={submit}>
        <div><p className="ni-filter-label">Tipo de caso</p><Select aria-label="Tipo de caso" defaultValue={type} options={caseTypeOptions} onChange={value => setType(value === "access" ? "access" : "general")} /></div>
        <div><Label htmlFor="ni-case-subject">Asunto</Label><Input id="ni-case-subject" type="text" value={subject} onChange={event => setSubject(event.target.value)} required maxLength={maxSubject} /></div>
        <NoteInput id="ni-new-case-note" note={note} setNote={setNote} />
        <Button size="sm" className="ni-primary self-start" type="submit" loading={busy} disabled={!subject.trim() || !note.trim()}>Crear caso</Button>
      </form>
    </>
  );
}

function CaseDetails({ item, client, busy, businessActions, onNote, onResolve }: {
  item: SupportCase;
  client?: ClientSummary;
  busy: boolean;
  businessActions?: ReactNode;
  onNote: (note: string) => Promise<boolean>;
  onResolve: () => void;
}) {
  const [note, setNote] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (note.trim() && await onNote(note.trim())) setNote("");
  }

  return (
    <>
      <div className="ni-case-heading">
        <h3>{item.subject}</h3><p>{caseLabel(item)}{client ? ` · ${client.username}` : ""}</p>
        <div className="ni-case-labels"><Badge tone="neutral">{caseTypes[item.type]}</Badge><StatusBadge item={item} /></div>
      </div>
      {businessActions}
      <section aria-label="Historial del caso">
        <h3>Historial del caso</h3>
        <ol className="ni-case-history">
          {item.history.map((entry, index) => <li key={`${entry.at}-${index}`}>
            <div><strong>{entry.actorUsername}</strong><time dateTime={entry.at}>{historyLabel(entry.at)}</time></div>
            {entry.emailChange ? (
              <section className="ni-business-history" aria-label="Cambio de correo de cuenta">
                <strong>Cambio de correo de cuenta SuperAdmin</strong>
                <dl>
                  <div><dt>Antes</dt><dd>{entry.emailChange.from}</dd></div>
                  <div><dt>Después</dt><dd>{entry.emailChange.to}</dd></div>
                  <div><dt>Motivo</dt><dd>{entry.emailChange.reason}</dd></div>
                  <div><dt>Solicitó</dt><dd>{entry.emailChange.requestedByUsername} · {historyLabel(entry.emailChange.requestedAt)}</dd></div>
                </dl>
              </section>
            ) : entry.kind === "business-action" && entry.action ? (
              <section className="ni-business-history" aria-label="Cambio de negocio">
                <strong>{businessActionLabels[entry.action.kind]} · {entry.action.businessName}</strong>
                <dl>
                  <div><dt>Antes</dt><dd>{entry.action.from || "Sin dato"}</dd></div>
                  <div><dt>Después</dt><dd>{entry.action.to}</dd></div>
                  <div><dt>Motivo</dt><dd>{entry.text}</dd></div>
                </dl>
              </section>
            ) : <p>{entry.kind === "resolved" ? "Marcó el caso como resuelto." : entry.text}</p>}
          </li>)}
        </ol>
      </section>
      {item.status === "open" && (
        <form className="ni-support-form" onSubmit={submit}>
          <NoteInput id="ni-case-note" note={note} setNote={setNote} />
          <div className="ni-case-actions">
            <Button size="sm" type="submit" variant="outline" loading={busy} disabled={!note.trim()}>Guardar nota</Button>
            <Button size="sm" className="ni-primary" disabled={busy || !!item.pendingAction} onClick={onResolve}>Marcar como resuelto</Button>
          </div>
        </form>
      )}
    </>
  );
}

export function ClientDrawer({ view, client, item, cases, busy, error, message, businessActions, canReturnToClient, onClose, onBack, onCase, onNew, onCreate, onNote, onResolve }: {
  view: DrawerView | null;
  client?: ClientSummary;
  item?: SupportCase;
  cases: SupportCase[];
  busy: boolean;
  error: string;
  message: string;
  businessActions?: ReactNode;
  canReturnToClient: boolean;
  onClose: () => void;
  onBack: (clientId: string) => void;
  onCase: (item: SupportCase, fromClient?: string) => void;
  onNew: (clientId: string) => void;
  onCreate: (body: NewCase) => void;
  onNote: (id: string, note: string) => Promise<boolean>;
  onResolve: (id: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const wasOpened = useRef(false);
  const open = !!view;
  const back = view?.type === "case" ? view.fromClient : view?.type === "new" ? view.clientId : undefined;
  const identity = view?.type === "case" ? view.caseId : view?.clientId;
  const screen = view?.type;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      wasOpened.current = true;
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!screen) return;
    titleRef.current?.focus();
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [screen, identity]);

  return (
    <dialog ref={dialogRef} className="ni-drawer" aria-labelledby="ni-drawer-title"
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (wasOpened.current) { wasOpened.current = false; onClose(); } }}>
      <header className="ni-drawer-header">
        <div>{back && <IconButton label="Volver a la ficha" onClick={() => onBack(back)} disabled={busy || !canReturnToClient}><ChevronLeftIcon aria-hidden="true" /></IconButton>}
          <h2 id="ni-drawer-title" tabIndex={-1} ref={titleRef}>{screen === "new" ? "Nuevo caso" : screen === "case" ? "Caso de soporte" : "Ficha del cliente"}</h2>
        </div>
        <IconButton label="Cerrar ficha" onClick={onClose} disabled={busy}><XMarkIcon aria-hidden="true" /></IconButton>
      </header>
      <div className="ni-drawer-scroll" ref={contentRef}>
        <div className="ni-drawer-content" key={`${screen}-${identity}`}>
          {error && <Alert variant="error" title="No pudimos guardar el cambio" message={error} />}
          {message && <p className="ni-drawer-feedback" role="status">{message}</p>}
          {screen === "client" && client && <ClientDetails client={client} cases={cases} onCase={next => onCase(next, client.id)} onNew={() => onNew(client.id)} />}
          {screen === "new" && client && <NewCaseForm client={client} busy={busy} onCreate={onCreate} />}
          {screen === "case" && item && <CaseDetails item={item} client={client} busy={busy} businessActions={businessActions} onNote={note => onNote(item.id, note)} onResolve={() => onResolve(item.id)} />}
        </div>
      </div>
    </dialog>
  );
}
