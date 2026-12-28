import { useEffect, useId, useRef, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, MagnifyingGlassIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { canRevoke, permissionSources, permissionStatuses, type Revocation } from "./permissions";
import { useMessagingPermissions, validInternationalPhone } from "./useMessagingPermissions";
import { replyModuleNames } from "./whatsapp";

interface PanelProps {
  businessId: string;
  dates: Intl.DateTimeFormat;
}

interface ConfirmationProps {
  target: Revocation;
  label: string;
  saving: boolean;
  cancel: () => void;
  confirm: () => void;
}

function RevocationDialog({ target, label, saving, cancel, confirm }: ConfirmationProps) {
  const title = useId();
  const all = target === "all";
  return (
    <ConfigModal className="wa-dialog" open labelledBy={title} onClose={() => { if (!saving) cancel(); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!saving) confirm(); }}>
        <h2 id={title}>{all ? "Registrar baja total" : `Revocar permiso de ${replyModuleNames[target]}`}</h2>
        {all ? (
          <p>Se bloquearán todos los envíos de WhatsApp de este negocio a <bdi>{label}</bdi>, incluidas las respuestas.</p>
        ) : (
          <p>El contacto <bdi>{label}</bdi> dejará de recibir avisos de {replyModuleNames[target]}.
            Los demás permisos se conservarán.</p>
        )}
        <div className="wa-actions">
          <Button variant="outline" className="bs-btn-secondary" disabled={saving} onClick={cancel}>Cancelar</Button>
          <Button type="submit" className="wa-primary" loading={saving}>
            {all ? "Confirmar baja total" : "Confirmar revocación"}
          </Button>
        </div>
      </form>
    </ConfigModal>
  );
}

function ReplyWindow({ until, dates }: { until: string | null; dates: Intl.DateTimeFormat }) {
  const end = until ? Date.parse(until) : 0;
  const [expired, setExpired] = useState(() => end <= Date.now());
  useEffect(() => {
    if (expired) return;
    const timer = window.setTimeout(() => setExpired(true), end - Date.now());
    return () => window.clearTimeout(timer);
  }, [end, expired]);
  return expired || !until ? <p>Ventana de respuesta cerrada.</p>
    : <p>Ventana de respuesta abierta hasta <time dateTime={until}>{dates.format(end)}</time>.</p>;
}

export function PermissionLookup({ businessId, dates }: PanelProps) {
  const { result, busy, confirmation, notice, error, clear, lookup, review, confirm } = useMessagingPermissions(businessId);
  const [phone, setPhone] = useState("");
  const [invalid, setInvalid] = useState(false);
  const field = useId();
  const hint = useId();
  const contact = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (busy || confirmation) return;
    if (trigger.current?.isConnected) trigger.current.focus();
    else if (result) contact.current?.focus();
    else document.getElementById(field)?.focus({ preventScroll: true });
    trigger.current = null;
  }, [field, busy, confirmation, result]);

  function openDialog(purpose: Revocation) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    review(purpose);
  }

  return (
    <div className="wa-permissions-body">
      <p>Cada mensaje del cliente abre una ventana de 24 horas para responder. Los avisos requieren autorización
        para cada finalidad y una plantilla aprobada. Si el cliente escribe <strong>BAJA</strong> o <strong>STOP</strong>,
        se bloquean todos los envíos.</p>
      {!result && !busy && (
        <form className="wa-permissions-search" autoComplete="off" onSubmit={(event) => {
          event.preventDefault();
          if (!validInternationalPhone(phone)) {
            setInvalid(true);
            document.getElementById(field)?.focus();
            return;
          }
          void lookup(phone);
          setPhone("");
        }}>
          <div>
            <Label htmlFor={field}>Teléfono internacional</Label>
            <Input id={field} type="tel" autoComplete="off" placeholder="+ y código de país" aria-describedby={hint}
              value={phone} required error={invalid} onChange={(event) => {
                setPhone(event.target.value);
                setInvalid(false);
                if (error) clear();
              }} />
          </div>
          <Button type="submit" variant="outline" className="bs-btn-secondary" disabled={!phone.trim()}
            startIcon={<MagnifyingGlassIcon aria-hidden="true" />}>Consultar permisos</Button>
          <small id={hint} role={invalid ? "alert" : undefined} className={invalid ? "wa-error" : undefined}>
            {invalid ? "Escribe + seguido del código de país y el número, sin espacios ni guiones."
              : "Usa el formato internacional E.164. El resultado mostrará el número enmascarado."}
          </small>
        </form>
      )}
      {error && <p role="alert" className="wa-error">{error}</p>}
      {busy === "lookup" && (
        <div className="wa-row">
          <SkeletonGroup label="Consultando permisos"><Skeleton height={28} width={160} /></SkeletonGroup>
          <Button variant="outline" className="bs-btn-secondary bs-btn-sm" onClick={clear}>Nueva consulta</Button>
        </div>
      )}
      {result && (
        <>
          <div className="wa-row">
            <div>
              <h3 ref={contact} tabIndex={-1}>Contacto <bdi>{result.senderLabel}</bdi></h3>
              {result.blocked ? (
                <p className="wa-error">Envíos bloqueados{result.blockedAt &&
                  <> desde <time dateTime={result.blockedAt}>{dates.format(new Date(result.blockedAt))}</time></>}.</p>
              ) : <ReplyWindow key={result.windowEndsAt} until={result.windowEndsAt} dates={dates} />}
            </div>
            <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={!!busy} onClick={clear}>Nueva consulta</Button>
          </div>
          {notice && <p className="wa-assigned" role="status">{notice}</p>}
          {result.permissions.length ? (
            <ul className="wa-permission-list" aria-label="Autorizaciones por finalidad">
              {result.permissions.map(({ purpose, status, at, source }) => (
                <li key={purpose} className="wa-row">
                  <div>
                    <strong>{replyModuleNames[purpose]}</strong>
                    <span>{permissionStatuses[status]}</span>
                    {(source || at) && <small>{source && permissionSources[source]}{source && at && " · "}
                      {at && <time dateTime={at}>{dates.format(new Date(at))}</time>}</small>}
                  </div>
                  {canRevoke(result, purpose) && (
                    <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={!!busy}
                      onClick={() => openDialog(purpose)}>Revocar permiso de {replyModuleNames[purpose]}</Button>
                  )}
                </li>
              ))}
            </ul>
          ) : <p>No hay permisos registrados para este contacto.</p>}
          {canRevoke(result, "all") && (
            <div className="wa-actions">
              <Button variant="ghost" className="bs-btn-ghost-danger" disabled={!!busy}
                onClick={() => openDialog("all")}>Registrar baja total</Button>
            </div>
          )}
          {confirmation && <RevocationDialog target={confirmation} label={result.senderLabel}
            saving={busy === "revoke"} cancel={() => review(null)} confirm={() => void confirm()} />}
        </>
      )}
    </div>
  );
}

export function MessagingPermissionsPanel(props: PanelProps) {
  const [open, setOpen] = useState(false);
  const title = useId();
  const content = useId();
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  return (
    <section className="wa-card wa-permissions" aria-labelledby={title}>
      <h2 id={title}>
        <button type="button" aria-expanded={open} aria-controls={content} onClick={() => setOpen(!open)}>
          <ShieldCheckIcon aria-hidden="true" />Permisos de mensajería<Chevron aria-hidden="true" />
        </button>
      </h2>
      <div id={content} hidden={!open}>{open && <PermissionLookup {...props} />}</div>
    </section>
  );
}
