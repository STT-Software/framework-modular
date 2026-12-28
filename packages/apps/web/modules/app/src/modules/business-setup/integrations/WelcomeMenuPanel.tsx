import { useEffect, useId, useRef, useState } from "react";
import { ArrowPathIcon, ChatBubbleBottomCenterTextIcon, ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Input } from "@/elements/form/input";
import { Button } from "@/elements/ui/button";
import { canChangeMenu, previewLimit, previewStates, previewTextLimit } from "./menu";
import { useWelcomeMenu, type PreviewStep } from "./useWelcomeMenu";

type MenuStore = ReturnType<typeof useWelcomeMenu>;

interface ConfirmationProps {
  enable: boolean;
  saving: boolean;
  cancel: () => void;
  confirm: () => void;
}

export function MenuConfirmation({ enable, saving, cancel, confirm }: ConfirmationProps) {
  const id = useId();
  return (
    <ConfigModal className="wa-dialog" open labelledBy={id} onClose={() => { if (!saving) cancel(); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!saving) confirm(); }}>
        <h2 id={id}>{enable ? "Activar menú de bienvenida" : "Desactivar menú de bienvenida"}</h2>
        {enable ? (
          <p>Al recibir mensajes nuevos, Necto enviará respuestas automáticas reales por WhatsApp
            <strong> solo a los teléfonos de prueba autorizados</strong>. Activar el menú no envía un mensaje ahora.</p>
        ) : (
          <p>Necto dejará de responder automáticamente a los mensajes nuevos de los teléfonos de prueba autorizados.
            Podrás seguir probando el menú sin enviar mensajes.</p>
        )}
        <div className="wa-actions">
          <Button variant="outline" className="bs-btn-secondary" disabled={saving} onClick={cancel}>Cancelar</Button>
          <Button type="submit" className="wa-primary" loading={saving}>
            {enable ? "Confirmar activación" : "Confirmar desactivación"}
          </Button>
        </div>
      </form>
    </ConfigModal>
  );
}

type ConversationProps = Pick<MenuStore, "testing" | "previewError" | "tryMessage" | "resetPreview"> & { steps: PreviewStep[] };

export function MenuConversation({ steps, testing, previewError, tryMessage, resetPreview }: ConversationProps) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const hint = useId();
  const last = steps.at(-1)?.result;
  const complete = steps.length >= previewLimit;

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [steps]);

  return (
    <div className="wa-menu-test">
      <div className="wa-row">
        <div>
          <strong>Prueba sin envío</strong>
          <p id={hint}>Usa datos ficticios. Esta conversación no llega a WhatsApp.</p>
        </div>
        <Button variant="outline" className="bs-btn-secondary bs-btn-sm" startIcon={<ArrowPathIcon aria-hidden="true" />}
          onClick={() => { resetPreview(true); setDraft(""); }}>Reiniciar</Button>
      </div>
      <div className="wa-menu-log" role="log" aria-label="Conversación de prueba" tabIndex={0} ref={log}>
        {!steps.length && <p className="wa-menu-start">Escribe «Hola» para ver las opciones del menú.</p>}
        {steps.map(({ label, result }, index) => (
          <div key={index}>
            <p className="wa-menu-user" dir="auto"><span className="sr-only">Tú. </span>{label}</p>
            {result.reply && <p dir="auto"><span className="sr-only">Necto. </span>{result.reply}</p>}
          </div>
        ))}
        {!!last?.buttons.length && !complete && (
          <div className="wa-actions">
            {last.buttons.map(({ id, title }) => (
              <Button key={id} variant="outline" size="sm" disabled={testing}
                onClick={() => void tryMessage({ choice: id })}>{title}</Button>
            ))}
          </div>
        )}
      </div>
      <div className="wa-row">
        <span role="status">{previewStates[last?.state ?? "idle"]}{last?.reply === null && " · Sin respuesta automática"}</span>
        <small>{steps.length}/{previewLimit} mensajes de prueba</small>
      </div>
      {previewError && <p role="alert" className="wa-error">{previewError}</p>}
      {complete ? <p>Alcanzaste el límite de la prueba. Pulsa Reiniciar para empezar otra conversación.</p> : (
        <form onSubmit={async (event) => {
          event.preventDefault();
          if (await tryMessage({ text: draft })) setDraft("");
        }}>
          <Input aria-label="Mensaje de prueba" aria-describedby={hint} autoComplete="off" maxLength={previewTextLimit}
            placeholder="Mensaje de prueba" value={draft} readOnly={testing} onChange={(event) => setDraft(event.target.value)} />
          <Button type="submit" variant="outline" className="bs-btn-secondary" disabled={!draft.trim()} loading={testing}>
            Probar mensaje
          </Button>
        </form>
      )}
    </div>
  );
}

export function WelcomeMenuPanel({ businessId }: { businessId: string }) {
  const store = useWelcomeMenu(businessId);
  const { menu, busy, error, steps, settings, resetPreview } = store;
  const [confirming, setConfirming] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = useId();
  const previewId = useId();

  if (!menu && !error) return <SkeletonGroup label="Cargando menú de bienvenida"><Skeleton height={150} radius={18} /></SkeletonGroup>;
  if (!menu) return (
    <div className="wa-card">
      <div className="wa-row">
        <p className="wa-error" role="alert">{error}</p>
        <Button variant="outline" className="bs-btn-secondary" onClick={() => void settings()}>Actualizar menú</Button>
      </div>
    </div>
  );
  const ready = menu.available && !!menu.modules.length;
  const status = menu.enabled ? (ready ? "Activo en prueba" : "En pausa") : "Desactivado";
  const Chevron = steps ? ChevronUpIcon : ChevronDownIcon;

  return (
    <section className="wa-card wa-menu" aria-labelledby={title}>
      <div className="wa-row">
        <div className="wa-actions">
          <h2 ref={heading} id={title} tabIndex={-1}><ChatBubbleBottomCenterTextIcon aria-hidden="true" />Menú de bienvenida</h2>
          <span className="wa-status" role="status" data-connected={menu.enabled && ready}>{status}</span>
        </div>
        <div className="wa-actions">
          <button type="button" className="wa-link wa-menu-toggle" aria-expanded={!!steps} aria-controls={previewId}
            onClick={() => resetPreview(!steps)}>
            {steps ? "Cerrar prueba" : "Probar sin enviar"}<Chevron aria-hidden="true" />
          </button>
          {canChangeMenu(menu) && (
            <Button variant="outline" className="bs-btn-secondary bs-btn-sm" disabled={!!busy} onClick={() => setConfirming(true)}>
              {menu.enabled ? "Desactivar menú" : "Activar menú"}
            </Button>
          )}
        </div>
      </div>
      <div className="wa-menu-summary">
        <div className="wa-menu-example">
          <p dir="auto">{menu.greeting}</p>
          <ul aria-label="Opciones de bienvenida">
            {menu.buttons.map((button) => <li key={button.id}>{button.title}</li>)}
          </ul>
        </div>
        <div>
          <p><strong>Menú</strong> muestra las opciones, <strong>Asesor</strong> solicita atención humana
            y <strong>Finalizar</strong> cierra la conversación.</p>
          <p>El contexto se conserva hasta 24 horas sin actividad. Elegir un módulo no crea turnos ni pedidos.</p>
          <p>{ready ? "Las respuestas reales se limitan a los teléfonos de prueba autorizados."
            : !menu.modules.length ? "Habilita un módulo para activar el menú. Puedes probar la opción de asesor."
            : "Puedes probar el menú mientras se prepara la línea de prueba."}</p>
        </div>
      </div>
      <div hidden={!steps} id={previewId}>
        {steps && <MenuConversation {...store} steps={steps} />}
      </div>
      {confirming && <MenuConfirmation enable={!menu.enabled} saving={busy === "write"}
        cancel={() => { setConfirming(false); heading.current?.focus(); }}
        confirm={async () => { await settings(!menu.enabled); setConfirming(false); heading.current?.focus(); }} />}
    </section>
  );
}
