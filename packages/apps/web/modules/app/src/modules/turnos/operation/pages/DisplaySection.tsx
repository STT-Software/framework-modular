import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useNavigate } from "react-router";
import { AppDialog, Field, InfoBox, PageHeading, Toggle, toastStore } from "@/modules/business-dashboard/public";
import { operationApi } from "../api/operationApi";
import { useRemote } from "../hooks/useRemote";
import { operationErrorMessage } from "../messages";
import { operationStore } from "../stores/operation.store";
import type { RoomScreen } from "../types";
import { IndependentScreens, RoomDistribution } from "../display/RoomDistribution";
import { RoomLink } from "../display/RoomLink";
import { base } from "./DashboardSection";
/** «Pantalla de sala»: lo que mostraría la pantalla de la sala de espera con los ajustes guardados, y esos ajustes. Solo el administrador. */
export const DisplaySection = observer(() => {
  const store = operationStore;
  const navigate = useNavigate();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string>();
  const screen = useRemote(() => store.run((token, _role, businessId) => operationApi.roomScreen(token, businessId, previewId)), [previewId]);
  const settings = screen.data?.settings;
  const separate = settings?.mode === "per-queue";
  const selected = store.queues.filter((queue) => !settings?.queueIds || settings.queueIds.includes(queue.id));
  const current = screen.data?.current;
  const next = screen.data?.upcoming ?? [];
  const recent = screen.data?.calls ?? [];
  return (
    <>
      <PageHeading
        eyebrow="TURNOS · TU OPERACIÓN"
        title={separate ? "Pantallas de sala" : "Pantalla de sala"}
        description={
          separate
            ? "Selecciona una fila para ver sus turnos o abre su pantalla en otra pestaña."
            : "Vista previa de las filas que comparten esta pantalla."
        }
        actions={
          <>
            <button type="button" className="nd-secondary" onClick={() => setSettingsOpen(true)}>
              Configurar pantalla
            </button>
            <button type="button" className="nd-secondary" onClick={() => navigate(base(store.businessId, "dashboard"))}>
              Volver a Turnos
            </button>
            {settings?.enabled && !separate && <RoomLink businessId={store.businessId} />}
          </>
        }
      />
      <div id="nd-content">
        {screen.error ? <InfoBox title="No pudimos cargar la pantalla">{screen.error}</InfoBox> : null}
        {settings && !settings.enabled ? (
          <InfoBox title="La pantalla de sala está apagada">
            Activa «Pantalla habilitada» en Configurar pantalla y guarda para abrir la sala en otra pestaña.
          </InfoBox>
        ) : null}
        {settings && separate && (
          <IndependentScreens
            businessId={store.businessId}
            queues={selected}
            enabled={settings.enabled}
            activeId={screen.data?.queue?.id}
            onPreview={setPreviewId}
          />
        )}
        <section className="nd-display">
          <header className="nd-display-header">
            <h2>{screen.data?.queue?.name ?? store.businessName}</h2>
            <span>{separate ? store.businessName : "Pantalla compartida"}</span>
          </header>
          <div className="nd-display-grid">
            <div className="nd-display-current">
              <span>{current ? "AHORA ES TU TURNO" : "EN ESPERA"}</span>
              <strong>{current ? current.code : "—"}</strong>
              <p>{current ? current.queueName : "En espera del próximo llamado"}</p>
              {current?.customer ? <p>{current.customer}</p> : null}
            </div>
            <div className="nd-display-next">
              <h3>Próximos turnos</h3>
              {next.map((ticket) => (
                <div key={ticket.ticketId} className="nd-display-line">
                  <strong>{ticket.code}</strong>
                  <span>{ticket.queueName}</span>
                </div>
              ))}
              {next.length === 0 ? <p className="nd-muted">No hay personas esperando.</p> : null}
            </div>
          </div>
          {settings?.message ? <footer className="nd-pad nd-muted">{settings.message}</footer> : null}
        </section>
        {recent.length > 0 ? (
          <section className="nd-card nd-pad" style={{ marginTop: 22 }}>
            <h2 style={{ fontSize: 16, marginBottom: 12 }}>Últimos llamados</h2>
            <div className="nd-activity-list">
              {recent.map((call) => (
                <div key={call.ticketId} className="nd-activity-item">
                  <div>
                    <strong>{call.code}</strong>
                    <p>{`${call.queueName}${call.customer ? ` · ${call.customer}` : ""} · ${new Date(call.calledAt).toLocaleTimeString("es", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
      {settingsOpen && settings ? <DisplaySettings current={settings} onClose={() => setSettingsOpen(false)} onSaved={screen.reload} /> : null}
    </>
  );
});
function DisplaySettings({ current, onClose, onSaved }: { current: RoomScreen["settings"]; onClose: () => void; onSaved: () => void }) {
  const store = operationStore;
  const [enabled, setEnabled] = useState(current.enabled);
  const [mode, setMode] = useState(current.mode);
  const [message, setMessage] = useState(current.message ?? "");
  const [names, setNames] = useState(current.customerName);
  const [sound, setSound] = useState(current.playSound);
  const [recent, setRecent] = useState(String(current.recentCalls));
  const [queueIds, setQueueIds] = useState<string[]>(current.queueIds ?? store.queues.map((queue) => queue.id));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const count = Number(recent);
    if (!Number.isInteger(count) || count < 1 || count > 10) return setError("Los llamados recientes deben estar entre 1 y 10.");
    if (!queueIds.length && enabled) return setError("Elige al menos una fila para la pantalla.");
    setBusy(true);
    try {
      await store.run((token, _role, businessId) =>
        operationApi.saveRoomScreen(token, businessId, {
          enabled,
          mode,
          queueIds: !queueIds.length || store.queues.every((q) => queueIds.includes(q.id)) ? null : queueIds,
          customerName: names,
          playSound: sound,
          recentCalls: count,
          message: message.trim() || null,
        }),
      );
      await store.readScope();
      toastStore.announce("Pantalla de sala actualizada.");
      onSaved();
      onClose();
    } catch (reason) {
      setError(operationErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AppDialog
      open
      title="Configurar pantalla de sala"
      submitLabel="Guardar pantalla"
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={save}
    >
      <div className="nd-permission-item">
        <div>
          <strong>Pantalla habilitada</strong>
          <small>Activa o apaga el uso de la pantalla de sala.</small>
        </div>
        <Toggle checked={enabled} label="Habilitar pantalla" onChange={setEnabled} />
      </div>
      <RoomDistribution queues={store.queues} mode={mode} onMode={setMode} queueIds={queueIds} onSelection={setQueueIds} />
      {current.enabled && current.mode !== mode && (
        <p className="nt-mode-notice">Al guardar, las pestañas del modo anterior dejarán de mostrar turnos.</p>
      )}
      {mode === "per-queue" && <h3 className="nt-common-settings">Ajustes para todas las pantallas</h3>}
      <Field id="nd-display-message" label="Mensaje de la pantalla">
        <textarea id="nd-display-message" rows={2} maxLength={120} value={message} onChange={(event) => setMessage(event.target.value)} />
      </Field>
      <Field id="nd-display-names" label="Nombre del cliente en pantalla" hint="Por defecto solo se muestra el nombre de pila.">
        <select id="nd-display-names" value={names} onChange={(event) => setNames(event.target.value as typeof names)}>
          <option value="hidden">Solo el número del turno</option>
          <option value="first-name">Número y nombre de pila</option>
          <option value="full">Número y nombre completo</option>
        </select>
      </Field>
      <Field id="nd-display-recent" label="Llamados recientes en pantalla (1 a 10)">
        <input id="nd-display-recent" type="number" min={1} max={10} value={recent} onChange={(event) => setRecent(event.target.value)} />
      </Field>
      <div className="nd-permission-item">
        <div>
          <strong>Aviso sonoro</strong>
          <small>Permite activar el sonido en la pestaña de la sala.</small>
        </div>
        <Toggle checked={sound} label="Aviso sonoro" onChange={setSound} />
      </div>
    </AppDialog>
  );
}
