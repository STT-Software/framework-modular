import { useEffect, useRef, useState, type FormEvent } from "react";
import { BriefcaseIcon } from "@heroicons/react/24/outline";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Select } from "@/elements/form/select";
import { Alert } from "@/elements/ui/alert";
import { Button } from "@/elements/ui/button";
import { Badge } from "./DashboardElements";
import { businessActionLabels, historyLabel, normalize } from "./dashboardModel";
import {
  internalApi, InternalApiError, type BusinessActionDraft, type BusinessActionKind, type BusinessActionRequest,
  type ClientSummary, type SupportBusiness, type SupportCase,
} from "./internalApi";

const actionOptions = Object.entries(businessActionLabels).map(([value, label]) => ({ value, label }));
const maxReason = 400;
const maxResults = 6;

type BusinessChoices = { status: "loading" | "error" } | { status: "ready"; businesses: SupportBusiness[]; revision: string; attempt: number };
type ActionCallbacks = {
  onApply: (caseId: string, action: BusinessActionRequest) => Promise<string | null>;
  onRetry: (caseId: string, operationId: string) => Promise<string | null>;
};

function OwnerPicker({ candidates, value, onChange, disabled }: {
  candidates: ClientSummary[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
}) {
  const [search, setSearch] = useState("");
  const query = normalize(search);
  const matches = candidates.filter(client => normalize(`${client.username} ${client.email}`).includes(query));
  const selected = candidates.find(client => client.id === value);

  return <fieldset className="ni-owner-picker" disabled={disabled}>
    <legend>Nuevo propietario</legend>
    <Label htmlFor="ni-owner-search" className="sr-only">Buscar un SuperAdmin</Label>
    <Input id="ni-owner-search" type="search" placeholder="Buscar por usuario o correo" value={search}
      onChange={event => setSearch(event.target.value)} maxLength={254} />
    {matches.length > 0 ? (
      <div className="ni-owner-options" role="group" aria-label="SuperAdmins registrados">
        {matches.slice(0, maxResults).map(client => (
          <label className="ni-owner-option" key={client.id}>
            <input type="radio" name="ni-new-owner" value={client.id} checked={client.id === value}
              onChange={() => onChange(client.id)} />
            <span><strong>{client.username}</strong><small>{client.email}</small></span>
          </label>
        ))}
      </div>
    ) : <p className="ni-business-hint">{candidates.length ? "No hay coincidencias." : "Hace falta otra cuenta de SuperAdmin registrada."}</p>}
    {matches.length > maxResults && <p className="ni-business-hint">Hay {matches.length} coincidencias. Escribe más para acotar la búsqueda.</p>}
    {selected && <p className="ni-business-hint" aria-live="polite">Destino seleccionado <strong>{selected.username}</strong></p>}
  </fieldset>;
}

function BusinessActionForm({ business, candidates, busy, onApply }: {
  business: SupportBusiness;
  candidates: ClientSummary[];
  busy: boolean;
  onApply: (action: BusinessActionRequest) => Promise<string | null>;
}) {
  const [kind, setKind] = useState<BusinessActionKind | "">("");
  const [email, setEmail] = useState("");
  const [administrator, setAdministrator] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [reason, setReason] = useState("");
  const [actionSelection, setActionSelection] = useState(0);
  const priorInput = useRef<{ fingerprint: string; operationId: string } | null>(null);
  const transfer = kind === "transfer-ownership";
  const transferConfirmed = candidates.some(client => client.id === ownerId) && confirmName === business.name;
  const emailActionComplete = Boolean(email.trim()) && (kind !== "business-administrator" || administrator.trim().length >= 2);
  const canSubmit = Boolean(reason.trim()) && (transfer ? transferConfirmed : emailActionComplete);

  function selectAction(value: BusinessActionKind | "") {
    setKind(value);
    setEmail("");
    setAdministrator("");
    setOwnerId("");
    setConfirmName("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !kind || !canSubmit) return;
    const common = { businessId: business.id, expectedVersion: business.version, reason: reason.trim() };
    let draft: BusinessActionDraft;
    if (kind === "transfer-ownership") {
      draft = { ...common, kind, newOwnerId: ownerId, confirmName };
    } else if (kind === "business-administrator") {
      draft = { ...common, kind, name: administrator.trim(), email: email.trim() };
    } else {
      draft = { ...common, kind, email: email.trim() };
    }
    const fingerprint = JSON.stringify(draft);
    const operationId = priorInput.current?.fingerprint === fingerprint
      ? priorInput.current.operationId
      : crypto.randomUUID();
    priorInput.current = { fingerprint, operationId };
    const message = await onApply({ ...draft, operationId });
    if (message === null) {
      priorInput.current = null;
      setReason("");
      selectAction("");
      setActionSelection(value => value + 1);
    }
  }

  return <form className="ni-support-form" onSubmit={submit}>
    <div>
      <p className="ni-filter-label">Acción</p>
      <Select aria-label="Acción" key={actionSelection} defaultValue={kind} placeholder="Selecciona una acción"
        options={actionOptions} onChange={value => selectAction(value as BusinessActionKind)} disabled={busy} />
    </div>
    {kind === "business-administrator" && <div>
      <Label htmlFor="ni-business-admin-name">Nombre del nuevo administrador</Label>
      <Input id="ni-business-admin-name" type="text" autoComplete="off" required maxLength={100}
        value={administrator} onChange={event => setAdministrator(event.target.value)} disabled={busy} />
    </div>}
    {kind && !transfer && <div>
      <Label htmlFor="ni-business-new-email">{kind === "contact-email" ? "Nuevo correo de contacto" : "Correo del nuevo administrador"}</Label>
      <Input id="ni-business-new-email" type="email" autoComplete="off" required maxLength={254}
        value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
    </div>}
    {transfer && <>
      <p className="ni-transfer-notice">La cuenta seleccionada se convertirá en propietaria y el negocio saldrá del espacio del dueño actual.</p>
      <OwnerPicker candidates={candidates} value={ownerId} onChange={setOwnerId} disabled={busy} />
      <div>
        <Label htmlFor="ni-business-confirm">Escribe el nombre exacto del negocio para confirmar</Label>
        <p className="ni-business-hint" id="ni-business-exact-name"><strong>{business.name}</strong></p>
        <Input id="ni-business-confirm" aria-describedby="ni-business-exact-name" type="text" autoComplete="off" required maxLength={120}
          value={confirmName} onChange={event => setConfirmName(event.target.value)} disabled={busy} />
      </div>
    </>}
    {kind && <div>
      <Label htmlFor="ni-business-reason">Motivo del cambio</Label>
      <textarea id="ni-business-reason" required maxLength={maxReason} value={reason} disabled={busy}
        onChange={event => setReason(event.target.value)} placeholder="Describe el motivo acordado para el cambio" />
    </div>}
    {kind && <Button size="sm" variant={transfer ? "destructive" : "primary"} className={transfer ? "self-start" : "ni-primary self-start"}
      type="submit" loading={busy}
      disabled={!canSubmit}>
      {transfer ? "Confirmar transferencia" : "Aplicar cambio"}
    </Button>}
  </form>;
}

export default function CaseBusinessActions({ item, clients, token, busy, onAccessError, onApply, onRetry }: ActionCallbacks & {
  item: SupportCase;
  clients: ClientSummary[];
  token: string | null;
  busy: boolean;
  onAccessError: (status: number) => boolean;
}) {
  const [choices, setChoices] = useState<BusinessChoices>({ status: "loading" });
  const [businessId, setBusinessId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const pending = item.pendingAction;
  const caseId = item.id;
  const revision = item.history.reduce((last, entry) => entry.action?.operationId ?? last, "");

  useEffect(() => {
    const controller = new AbortController();
    internalApi.caseBusinesses(token, caseId, controller.signal).then(({ businesses }) => {
      if (!controller.signal.aborted) setChoices({ status: "ready", businesses, revision, attempt });
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof InternalApiError && onAccessError(error.status)) return;
      setChoices({ status: "error" });
    });
    return () => controller.abort();
  }, [attempt, caseId, onAccessError, revision, token]);

  const loadingBusinesses = choices.status === "loading" || (choices.status === "ready" && choices.revision !== revision);
  const businesses = choices.status === "ready" && !loadingBusinesses ? choices.businesses : [];
  const refreshingBusinesses = choices.status === "ready" && choices.attempt !== attempt;
  const business = businesses.find(option => option.id === businessId) ?? (businesses.length === 1 ? businesses[0] : undefined);
  const options = businesses.map(option => ({ value: option.id, label: option.name }));

  async function retry() {
    if (!pending || busy) return;
    setProblem(null);
    setProblem(await onRetry(caseId, pending.operationId));
  }

  return <section className="ni-business-actions" aria-labelledby="ni-business-actions-title" aria-busy={busy || loadingBusinesses}>
    <header>
      <span className="ni-row-icon ni-tone-purple"><BriefcaseIcon aria-hidden="true" /></span>
      <div><h3 id="ni-business-actions-title">Acciones del negocio</h3><p>Los cambios quedan registrados en el historial del caso.</p></div>
    </header>
    {pending ? (
      <div className="ni-business-pending">
        <strong>{businessActionLabels[pending.kind]}</strong>
        <p>Quedó pendiente desde el {historyLabel(pending.at)}. Reintenta para completar el mismo cambio.</p>
        <Button size="sm" variant="outline" loading={busy} onClick={() => { void retry(); }}>Reintentar cambio</Button>
      </div>
    ) : loadingBusinesses ? <SkeletonGroup className="ni-business-loading" label="Cargando negocios del caso">
      <Skeleton height={30} radius={8} /><Skeleton height={42} radius={8} />
    </SkeletonGroup> : choices.status === "error" ? <div className="ni-business-pending">
      <p>No pudimos consultar los negocios de esta cuenta.</p>
      <Button size="sm" variant="outline" onClick={() => { setChoices({ status: "loading" }); setAttempt(value => value + 1); }}>Reintentar consulta</Button>
    </div> : businesses.length === 0 ? <p className="ni-business-hint">Esta cuenta no tiene negocios disponibles para gestionar.</p> : <>
      <div>
        <p className="ni-filter-label">Negocio</p>
        <Select key={options.map(option => option.value).join(",")} aria-label="Negocio" defaultValue={business?.id} options={options} placeholder="Selecciona un negocio"
          onChange={setBusinessId} disabled={busy || refreshingBusinesses} />
      </div>
      {business && <>
        <dl className="ni-detail-facts">
          <div><dt>Estado</dt><dd><Badge tone={business.active ? "green" : "neutral"}>{business.active ? "Activo" : "Pausado"}</Badge></dd></div>
          <div><dt>Correo de contacto</dt><dd>{business.contactEmail || "Sin correo de contacto"}</dd></div>
          <div><dt>Administrador</dt><dd>{business.administrator.name}<small>{business.administrator.email}</small></dd></div>
        </dl>
        <BusinessActionForm key={`${business.id}-${business.version}`} business={business}
          candidates={clients.filter(client => client.id !== item.clientId)} busy={busy || refreshingBusinesses}
          onApply={async action => {
            setProblem(null);
            const result = await onApply(caseId, action);
            setProblem(result);
            if (result !== null) setAttempt(value => value + 1);
            return result;
          }} />
      </>}
    </>}
    {problem && <Alert variant="error" title="No pudimos completar el cambio" message={problem} />}
  </section>;
}
