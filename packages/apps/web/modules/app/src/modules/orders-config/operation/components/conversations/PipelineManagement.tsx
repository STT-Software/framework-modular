import { isModuleAvailable } from "@/config/moduleAvailability";
import { assistanceMetrics, duplicateCriteria, thresholdLabels, type AutomationRule } from "../../domain/assistance";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { observer } from "mobx-react-lite";
import { ArrowDownIcon, ArrowUpIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { Input } from "@/elements/form/input";
import { CHANNEL_LABELS, PIPELINE_STAGES } from "../../domain/conversationsDomain";
import { emptyFilters, filterOwners, type PipelineFilters, type StageStyle, type pipelineMetrics } from "../../domain/pipeline";
import { formatCOP } from "../../domain/order";
import type { ConversationsStore } from "../../stores/ConversationsStore";
import "./pipelineManagement.css";

function Panel({ title, children, close, busy }: {
  title: string; children: ReactNode; close: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = ref.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  return <dialog className="op-dialog pipeline-panel" aria-label={title} ref={ref}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header><h2>{title}</h2>
      <button type="button" aria-label="Cerrar" disabled={busy} onClick={close}><XMarkIcon className="size-5" /></button>
    </header>
    {children}
  </dialog>;
}

export const FiltersPanel = observer(function FiltersPanel({ store, filters, apply, close }: {
  store: ConversationsStore; filters: PipelineFilters; apply: (filters: PipelineFilters) => void; close: () => void;
}) {
  const [draft, set] = useState(filters);
  const invalid = (draft.from && draft.to && draft.from > draft.to) ||
    (draft.openedFrom && draft.openedTo && draft.openedFrom > draft.openedTo);
  const field = (name: Exclude<keyof PipelineFilters, "stages">) => ({
    value: draft[name], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      set({ ...draft, [name]: event.target.value }),
  });
  return <Panel title="Filtros del pipeline" close={close}>
    <section className="op-section">
      <div className="pipeline-pair">
        <label>Responsable<select aria-label="Responsable" {...field("owner")}>
          <option value="">Todos</option><option value="unassigned">Sin asignar</option>
          {filterOwners(store.owners, store.conversations).map(owner =>
            <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select></label>
        <label>Canal<select aria-label="Canal" {...field("channel")}><option value="">Todos</option>
          {Object.entries(CHANNEL_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <h3>Etapas</h3>
      <div className="pipeline-choices">{store.stages.map(stage =>
        <button type="button" key={stage.id} aria-pressed={draft.stages.includes(stage.id)}
          onClick={() => set({ ...draft, stages: draft.stages.includes(stage.id)
            ? draft.stages.filter(id => id !== stage.id) : [...draft.stages, stage.id] })}>
          <i style={{ background: stage.color }} />{stage.label}
        </button>)}</div>
      <p>Sin selección se incluyen todas las etapas. Las fechas corresponden a {store.timezone}.</p>
    </section>
    <section className="op-section">
      <h3>Oportunidades abiertas</h3>
      <label>Próxima acción<select aria-label="Próxima acción" {...field("task")}>
        <option value="">Todas</option><option value="overdue">Vencida</option>
        <option value="planned">Programada sin vencer</option><option value="none">Sin próxima acción</option>
      </select></label>
      <div className="pipeline-pair">
        <label>Apertura desde<Input type="date" {...field("openedFrom")} /></label>
        <label>Apertura hasta<Input type="date" {...field("openedTo")} /></label>
      </div>
    </section>
    <section className="op-section">
      <h3>Resultados y tasa de cierre</h3>
      <p>Se considera el responsable y la etapa al cerrar. Las fechas incluyen ambos días.</p>
      <div className="pipeline-pair">
        <label>Cierre desde<Input type="date" {...field("from")} /></label>
        <label>Cierre hasta<Input type="date" {...field("to")} /></label>
      </div>
      {invalid && <p role="alert">La fecha inicial debe ser anterior o igual a la final.</p>}
    </section>
    <footer><Button size="sm" variant="ghost" onClick={() => set(emptyFilters)}>Restablecer</Button>
      <Button size="sm" disabled={!!invalid} onClick={() => apply(draft)}>Aplicar filtros</Button></footer>
  </Panel>;
});

function styleOf({ id, label, color }: StageStyle) { return { id, label, color }; }

export const LayoutPanel = observer(function LayoutPanel({ store, close, done }: {
  store: ConversationsStore; close: () => void; done: () => void;
}) {
  const [version] = useState(store.layout?.version ?? 0);
  const [draft, set] = useState(() => store.stages.map(styleOf));
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const names = draft.map(s => s.label.trim().replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
  const invalid = names.includes("") || new Set(names).size !== names.length;
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= draft.length) return;
    const next = [...draft];
    next.splice(to, 0, next.splice(from, 1)[0]);
    set(next);
  }
  function edit(index: number, patch: Partial<StageStyle>) {
    set(draft.map((stage, i) => index === i ? { ...stage, ...patch } : stage));
  }
  async function publish() {
    const result = await store.publishLayout(version, draft);
    if (result.ok) done();
    else setError(result.error);
  }
  return <Panel title={review ? "Revisar etapas" : "Personalizar etapas"} busy={store.saving} close={close}>
    <section className="op-section">
      <p>{review ? "Este orden y estos nombres serán visibles para todo el negocio al actualizar." :
        "Arrastra las filas o usa las flechas. El orden visual conserva las reglas, los porcentajes y el historial."}</p>
      {draft.map((stage, i) => {
        const original = PIPELINE_STAGES.find(item => item.id === stage.id)!;
        return <div className="pipeline-stage" key={stage.id} draggable={!review}
          onDragStart={event => event.dataTransfer.setData("application/necto-stage", stage.id)}
          onDragOver={event => event.preventDefault()}
          onDrop={event => {
            if (review) return;
            event.preventDefault();
            move(draft.findIndex(item => item.id === event.dataTransfer.getData("application/necto-stage")), i);
          }}>
          <small>{i + 1} · {original.label}{stage.id === "initial_contact" && " · Entrada inicial"}</small>
          {review ? <strong><i style={{ background: stage.color }} />{stage.label}</strong> : <>
            <input type="color" value={stage.color} aria-label={`Color de ${original.label}`}
              onChange={event => edit(i, { color: event.target.value })} />
            <Input maxLength={36} value={stage.label} aria-label={`Nombre de ${original.label}`}
              onChange={event => edit(i, { label: event.target.value })} />
            <button type="button" disabled={!i} aria-label={`Subir ${original.label}`} onClick={() => move(i, i - 1)}>
              <ArrowUpIcon className="size-4" /></button>
            <button type="button" disabled={i === draft.length - 1} aria-label={`Bajar ${original.label}`} onClick={() => move(i, i + 1)}>
              <ArrowDownIcon className="size-4" /></button>
          </>}
        </div>;
      })}
      {invalid && <p role="alert">Escribe cinco nombres distintos, sin repetir nombres con otras mayúsculas o tildes.</p>}
      {error && <div role="alert">{error} <Button size="sm" variant="outline"
        onClick={() => { void store.load(); close(); }}>Actualizar etapas</Button></div>}
    </section>
    <footer>
      {!review && <Button size="sm" variant="ghost" onClick={() => set(PIPELINE_STAGES.map(styleOf))}>Restablecer</Button>}
      <Button size="sm" variant="outline" disabled={store.saving} onClick={review ? () => setReview(false) : close}>
        {review ? "Volver" : "Descartar"}</Button>
      <Button size="sm" disabled={invalid || store.saving} onClick={review ? publish : () => setReview(true)}>
        {review ? "Publicar etapas" : "Revisar"}</Button>
    </footer>
  </Panel>;
});

export const ActiveFilters = observer(function ActiveFilters({ store, filters, clear }: {
  store: ConversationsStore; filters: PipelineFilters; clear: () => void;
}) {
  const owner = filterOwners(store.owners, store.conversations).find(item => item.id === filters.owner);
  const taskLabels: Record<string, string> = {
    planned: "Programadas sin vencer", overdue: "Vencidas", none: "Sin próxima acción",
  };
  const labels = [
    filters.owner && (owner?.name ?? "Sin asignar"),
    Object.entries(CHANNEL_LABELS).find(([id]) => id === filters.channel)?.[1],
    ...store.stages.filter(stage => filters.stages.includes(stage.id)).map(stage => stage.label),
    taskLabels[filters.task],
    filters.openedFrom && "Apertura desde " + filters.openedFrom,
    filters.openedTo && "Apertura hasta " + filters.openedTo,
    filters.from && "Cierre desde " + filters.from,
    filters.to && "Cierre hasta " + filters.to,
  ].filter(Boolean);
  return <div className="pipeline-active" aria-label="Filtros activos">
    <span>{labels.join(" · ")}</span>
    <button type="button" onClick={clear}>Limpiar filtros</button>
  </div>;
});

export function Metrics({ stats, filters, projected, visits, agendaError }: {
  visits: number | null | undefined; agendaError: string;
  stats: ReturnType<typeof pipelineMetrics>; filters: PipelineFilters; projected: number;
}) {
  const { open, total, unknown, overdue, won, lost, rate } = stats;
  const period = filters.from || filters.to ? [filters.from || "Inicio", filters.to || "Actualidad"].join(" – ") : "Todo el historial";
  return <dl className="pipeline-metrics" aria-label="Indicadores del seguimiento">
    <div><dt>Abiertas</dt><dd>{open}</dd><small>{projected ? `+ ${projected} hilos sin abrir` : "Oportunidades"}</small></div>
    <div><dt>Valor abierto</dt><dd>{open > unknown ? formatCOP(total) : "Sin estimar"}</dd>
      <small>{unknown ? `${unknown} sin estimar` : "Pedidos y estimaciones"}</small></div>
    <div><dt>Vencidas</dt><dd>{overdue}</dd><small>Acciones pendientes</small></div>
    {isModuleAvailable("agendamiento") && <div><dt>Citas a 7 días</dt>
      {typeof visits === "number" ? <><dd>{visits}</dd><small>En abiertas visibles</small></> :
        <dd className="pipeline-agenda-state">{agendaError || (visits === null ? "Sin conexión con Agenda" : "Consultando…")}</dd>}
    </div>}
    <div><dt>Tasa de cierre</dt><dd>{rate === null ? "Sin cierres" : rate.toLocaleString("es-CO") + " %"}</dd>
      <small>{period}</small></div>
    <div><dt>Resultados</dt><dd>{won} {won === 1 ? "ganada" : "ganadas"}</dd><small>{lost} {lost === 1 ? "perdida" : "perdidas"}</small></div>
  </dl>;
}

const AutomationSettings = observer(function AutomationSettings({ store }: { store: ConversationsStore }) {
  const [version] = useState(store.assistance.version);
  const [active, setActive] = useState(!!store.assistance.rules?.length);
  const [rules, setRules] = useState<AutomationRule[]>(() => store.stages.map(({ id }) => {
    const rule = store.assistance.rules?.find(item => item.stage === id);
    return rule ? { ...rule } : { stage: id, threshold: "suggest", phrase: "" };
  }));
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState("");
  const moves = active && rules.some(rule => rule.threshold !== "suggest");
  const duplicate = active && duplicateCriteria(rules);
  function edit(index: number, patch: Partial<AutomationRule>) {
    setRules(rules.map((rule, i) => index === i ? { ...rule, ...patch } : rule));
    setApproved(false);
  }
  async function save() {
    const result = await store.setAssistance(true, active ? rules : undefined, version);
    if (!result.ok) setError(result.error);
  }
  return <section className="op-section">
    <h3>Automatización</h3>
    <div className="pipeline-choices" role="group" aria-label="Modo de análisis">
      <button type="button" aria-pressed={!active} onClick={() => { setActive(false); setApproved(false); }}>A solicitud</button>
      <button type="button" aria-pressed={active} onClick={() => setActive(true)}>Al recibir mensajes</button>
    </div>
    {active ? <>
      <p>El análisis comienza con cinco mensajes del cliente y un minuto de silencio. Para repetir se necesitan tres mensajes nuevos y tres minutos desde el análisis anterior.</p>
      <p>Elige la acción por destino. Puedes añadir una frase exacta del cliente a cada etapa. Las preguntas y señales ambiguas siempre requieren revisión.</p>
      {rules.map((rule, index) => {
        const stage = store.stages.find(item => item.id === rule.stage)!;
        return <div className="automation-rule" key={rule.stage}>
          <strong><i className="pipeline-dot" style={{ background: stage.color }} />{stage.label}</strong>
          <select aria-label={"Acción para " + stage.label} value={rule.threshold}
            onChange={event => edit(index, { threshold: event.target.value as AutomationRule["threshold"] })}>
            {Object.entries(thresholdLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
          <Input id={"criterion-" + rule.stage} aria-label={"Frase para " + stage.label}
            value={rule.phrase} maxLength={300} placeholder="Frase exacta opcional"
            onChange={event => edit(index, { phrase: event.target.value })} />
        </div>;
      })}
      {duplicate && <p role="alert">Una frase solo puede corresponder a una etapa.</p>}
      {moves && <label className="automation-approval">
        <input type="checkbox" checked={approved} onChange={event => setApproved(event.target.checked)} />
        Revisé los resultados de las reglas y autorizo los movimientos seleccionados. Se respetan las etapas fijadas y los pedidos vinculados.
      </label>}
    </> : <p>El equipo solicita cada sugerencia. Guardar este modo elimina las reglas automáticas.</p>}
    <Button size="sm" disabled={store.saving || duplicate || (moves && !approved)} onClick={() => void save()}>Guardar automatización</Button>
    {error && <p role="alert">{error}</p>}
  </section>;
});

export const AssistancePanel = observer(function AssistancePanel({ store, close }: {
  store: ConversationsStore; close: () => void;
}) {
  const [error, setError] = useState("");
  const { enabled } = store.assistance;
  const { stages, averageSeconds } = assistanceMetrics(store.conversations);
  async function toggle() {
    const result = await store.setAssistance(!enabled);
    setError(result.ok ? "" : result.error);
  }
  return <Panel title="Asistencia del pipeline" close={close} busy={store.saving}>
    <section className="op-section">
      <h3 role="status">{enabled ? "Activa para este negocio" : "Desactivada para este negocio"}</h3>
      <p role="status">{store.assistance.rules?.length ? "Análisis automático activo" : "Análisis a solicitud"}</p>
      <p>La asistencia funciona con reglas locales. Los movimientos requieren autorización por etapa.</p>
      <p>Solo se analizan mensajes del cliente. No se envían respuestas ni se registran pagos.</p>
      <Button size="sm" disabled={store.saving} onClick={() => void toggle()}>
        {enabled ? "Desactivar asistencia" : "Activar asistencia"}
      </Button>
      {error && <p role="alert">{error}</p>}
    </section>
    {enabled && <AutomationSettings store={store} key={store.assistance.version} />}
    <section className="op-section">
      <h3>Revisión por etapa sugerida</h3>
      {!stages.size && <p>Aún no se han generado sugerencias.</p>}
      {store.stages.map(stage => {
        const row = stages.get(stage.id);
        if (!row) return null;
        return <div className="assist-summary" key={stage.id}>
          <strong>{stage.label} · {row.generated}</strong>
          <p>Movidas automáticamente {row.moved} · Aceptadas {row.accepted} · Corregidas {row.corrected} · Descartadas {row.dismissed}</p>
        </div>;
      })}
      <p>Historial del negocio sin filtros. Una corrección indica que se eligió otra etapa. El tiempo medio corresponde a decisiones humanas.</p>
      <p>{averageSeconds === null ? "Sin revisiones todavía." : "Tiempo medio hasta la decisión · " + averageSeconds + " s."} Coste de proveedor · $0 COP.</p>
    </section>
  </Panel>;
});
