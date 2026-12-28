import { useState } from "react";
import { ArrowUpRightIcon } from "@heroicons/react/24/outline";
import { Skeleton } from "@/components/skeleton";
import { OrderSearch } from "./OrderSearch";
import { assignedTasks, orderStage, stageToListGroup } from "../domain/orderNavigation";
import type { Order } from "../domain/order";
import {
  Badge,
  CardHeading,
  Icon,
  InfoBox,
  PageHeading,
  SectionHeading,
  Stat,
  initials,
} from "@/modules/business-dashboard/public";
import {
  ALL_OPERATOR_STAGES,
  type ConfirmationMode,
  type ModalityType,
  type OrderOperator,
  type OrderOperatorStage,
  type PedidosOperatorView,
} from "../../types";

const stageLabels: Record<OrderOperatorStage, string> = {
  confirmation: "Confirmación",
  preparation: "Preparación",
  dispatch: "Despacho",
};

const stageDescriptions: Record<OrderOperatorStage, string> = {
  confirmation: "Recepción, validación de pago y confirmación de pedidos entrantes en tiempo real.",
  preparation: "Organiza el alistamiento, cocina o empaque respetando los tiempos objetivo.",
  dispatch: "Coordina el despacho con mensajería propia, transportadoras o entrega en local.",
};

const modalityLabels: Record<ModalityType, string> = {
  delivery: "Envío a domicilio",
  pickup: "Retiro en local",
  on_site: "En el establecimiento",
};

const confirmationLabels: Record<ConfirmationMode, string> = {
  manual: "Manual",
  automatic: "Auto",
  agent: "Agente (confirmación manual)",
};

export function OperationDashboard({
  view, operatorCount, operators, isAdmin, orders, loadError, onOpenOrders, onOpenList, onSearch,
  onOpenIncidents, onOpenOperators,
}: {
  orders?: Order[];
  loadError: string | null;
  onOpenList: (query: string) => void;
  onSearch: (query: string) => void;
  view: PedidosOperatorView;
  operatorCount: number;
  operators: OrderOperator[];
  isAdmin: boolean;
  onOpenOrders?: () => void;
  onOpenIncidents?: () => void;
  onOpenOperators?: () => void;
}) {
  const [query, setQuery] = useState("");
  const tasks = assignedTasks(isAdmin, view.operator.stages);
  const counts = new Map<string, number>();
  for (const order of orders ?? []) {
    const stage = orderStage(order);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }
  const assignedSet = new Set(view.operator.stages);
  const open = view.schedule.openNow;
  const modalities = view.modalities.map(modality => modalityLabels[modality]).join(" · ");

  return (
    <>
      <PageHeading
        eyebrow="PEDIDOS · TU OPERACIÓN"
        title={tasks.length === 2 && tasks[0]?.role === "dispatch" ? "Tu turno de despacho" : "Tu jornada de pedidos"}
        description={view.business.name + (open === true ? " · Abierto ahora" : open === false ? " · Fuera de horario" : "")}
        actions={
          <>
            {onOpenIncidents ? (
              <button type="button" className="nd-secondary" onClick={onOpenIncidents}>
                Novedades de entrega
              </button>
            ) : null}
            {onOpenOrders ? (
              <button type="button" className="nd-primary" onClick={onOpenOrders}>
                Ver pedidos
              </button>
            ) : null}
          </>
        }
      />
      <div id="nd-content">
        <div className="mb-5 space-y-4">
          <OrderSearch value={query} onChange={setQuery} onSubmit={onSearch} />
          {loadError && <p role="alert" className="text-sm text-error-600 dark:text-error-400">{loadError}</p>}
          {orders ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
              {tasks.map(task => (
                <button key={task.stage} type="button"
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-left text-sm text-ink-body transition-colors hover:border-brand-500 sm:flex-wrap dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                  onClick={() => {
                    const group = stageToListGroup(task.stage);
                    onOpenList(group === "in_transit" ? "grupo=in_transit" : `grupo=${group}&etapa=${task.stage}`);
                  }}>
                  <strong className="text-2xl tabular-nums text-ink-title dark:text-white">{counts.get(task.stage) ?? 0}</strong>
                  <span className="flex-1 sm:order-last sm:basis-full">{task.label}</span>
                  <ArrowUpRightIcon className="ml-auto size-4 text-gray-500" aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : !loadError && <Skeleton width="100%" height={100} radius={16} />}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="nd-secondary" onClick={() => onOpenList("grupo=scheduled")}>
              Programados {orders && ("(" + (counts.get("scheduled") ?? 0) + ")")}
            </button>
            <button type="button" className="nd-secondary" onClick={() => onOpenList("grupo=closed")}>
              Historial {orders && ("(" + ((counts.get("delivered") ?? 0) + (counts.get("cancelled") ?? 0)) + ")")}
            </button>
          </div>
        </div>
        <details>
          <summary className="mb-4 cursor-pointer py-3 text-sm font-bold text-ink-title dark:text-white">Estado del negocio y etapas</summary>
        <div className="nd-control-top">
          <section className="nd-now-card">
            <div className="nd-now-copy">
              <span className="nd-eyebrow">ESTADO DEL NEGOCIO</span>
              <h2>{open === true ? "Abierto ahora" : open === false ? "Fuera de horario" : "Horario por definir"}</h2>
              <p>
                {view.modalities.length > 0
                  ? `${modalities} · ${view.operator.stages.length} de 3 etapas habilitadas`
                  : "Todavía no hay modalidades habilitadas para este negocio."}
              </p>
              <div style={{ marginTop: 15 }}>
                <Badge color="purple">
                  {isAdmin
                    ? `${operatorCount} ${operatorCount === 1 ? "operador" : "operadores"}`
                    : `${view.operator.stages.length} de 3 etapas`}
                </Badge>
              </div>
            </div>
            <div className="nd-now-ticket" aria-hidden="true">
              <Icon name="tickets" />
              <strong>{initials(view.business.name)}</strong>
              <small>Una conexión a la vez.</small>
            </div>
          </section>
          <div className="nd-control-stats">
            <Stat label="Modalidades" value={view.modalities.length} icon="grid" foot={modalities || "Sin habilitar"} />
            <Stat
              label="Tus etapas"
              value={view.operator.stages.length}
              unit="/ 3"
              icon="queue"
              foot={view.operator.stages.map(stage => stageLabels[stage]).join(" · ") || "Sin etapas asignadas"}
            />
            {isAdmin ? (
              <Stat label="Operadores" value={operatorCount} icon="users" foot="Equipo de Pedidos" />
            ) : (
              <Stat
                label="Horario"
                value={open === true ? "Abierto" : open === false ? "Cerrado" : "—"}
                icon="clock"
                foot="Según el horario del negocio"
              />
            )}
            <Stat
              label="Confirmación"
              value={confirmationLabels[view.confirmationMode]}
              icon="check"
              foot="Modo configurado en el módulo"
            />
          </div>
        </div>
        <SectionHeading
          title="Las etapas de tu operación"
          description={isAdmin ? "Un espacio propio para cada parte del pedido." : "Solo las etapas que puedes atender."}
        />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14, marginBottom: 18 }}>
          {ALL_OPERATOR_STAGES.filter(stage => isAdmin || assignedSet.has(stage)).map(stage => (
            <section key={stage} className="nd-card nd-pad">
              <CardHeading
                title={stageLabels[stage]}
                description={stageDescriptions[stage]}
                right={
                  <Badge color={assignedSet.has(stage) ? "green" : ""}>
                    {assignedSet.has(stage) ? "Habilitada" : "Sin asignar"}
                  </Badge>
                }
              />
            </section>
          ))}
        </div>
        </details>
        <div className="nd-two-columns">
          <section className="nd-card">
            {isAdmin ? (
              <>
                <div className="nd-pad" style={{ paddingBottom: 0 }}>
                  <CardHeading
                    title="El equipo, conectado"
                    description="Operadores y etapas que atiende cada uno"
                    right={
                      onOpenOperators ? (
                        <button type="button" className="nd-text-button" onClick={onOpenOperators}>
                          Ver equipo
                        </button>
                      ) : undefined
                    }
                  />
                </div>
                <div className="nd-pad" style={{ paddingTop: 6 }}>
                  {operators.length === 0 ? (
                    <p className="nd-muted">Todavía no hay operadores en Pedidos.</p>
                  ) : (
                    operators.slice(0, 5).map(operator => (
                      <div key={operator.id} className="nd-person-cell" style={{ padding: "10px 0" }}>
                        <span className="nd-avatar">{initials(operator.name)}</span>
                        <div>
                          <strong>{operator.name}</strong>
                          <small>{operator.stages.map(stage => stageLabels[stage]).join(" · ")}</small>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="nd-pad">
                <CardHeading title="Tu espacio de trabajo" description="Las etapas que te asignó el administrador" />
                <InfoBox title="Un acceso a tu medida">
                  Puedes consultar y atender únicamente las etapas que te asignaron. El administrador decide cuáles ves.
                </InfoBox>
              </div>
            )}
          </section>
          <section className="nd-card nd-pad">
            <CardHeading title="Cómo se mueve un pedido" description="De la confirmación a la entrega" />
            <InfoBox title="Tres etapas, un solo flujo">
              Cada pedido pasa por confirmación, preparación y despacho. La configuración del módulo decide qué modalidades
              están habilitadas y quién atiende cada etapa.
            </InfoBox>
          </section>
        </div>
      </div>
    </>
  );
}
