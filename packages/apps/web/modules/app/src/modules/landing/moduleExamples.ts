import { landingModules, type LandingModuleId } from "./previewData";

export type ModuleSelection = {
  selected: LandingModuleId;
  select: (id: LandingModuleId) => void;
};

type Example = {
  next: LandingModuleId;
  headline: string;
  connection: string;
  task: string;
  action: string;
  result: string;
};

export const examples = {
  referrals: {
    next: "scheduling",
    headline: "De una recomendación a una reserva.",
    connection: "Sofía recomienda tu negocio a Ana. Le compartes los horarios para que elija cuándo visitarte.",
    task: "Registra quién recomendó tu negocio a Ana.",
    action: "Registrar recomendación",
    result: "Ana quedó registrada como referida de Sofía.",
  },
  scheduling: {
    next: "appointments",
    headline: "De la reserva a la cita.",
    connection: "Publicas tus horarios. Sofía reserva el miércoles y tu equipo confirma la cita.",
    task: "Elige la hora de la reserva de Sofía para el miércoles.",
    action: "Reservar horario",
    result: "Cita reservada para el miércoles a las",
  },
  appointments: {
    next: "queues",
    headline: "Cada cliente en su turno.",
    connection: "Cuando Sofía llega a su cita, verificas su reserva y le asignas un turno de atención.",
    task: "Confirma la asistencia de Sofía a su cita.",
    action: "Confirmar asistencia",
    result: "Sofía confirmó su asistencia.",
  },
  queues: {
    next: "orders",
    headline: "Recogidas en orden.",
    connection: "Llamas el turno de Daniel. Cuando llega al mostrador, consultas el pedido que viene a recoger.",
    task: "Llama al siguiente cliente de la fila al módulo 2.",
    action: "Llamar al siguiente",
    result: "Daniel puede pasar al módulo 2.",
  },
  orders: {
    next: "queues",
    headline: "Del pedido al mostrador.",
    connection: "Ana prefiere recoger su pedido. Cuando llega al negocio, le asignas un turno para la entrega.",
    task: "Actualiza el estado del pedido de Ana cuando salga a reparto.",
    action: "Marcar en camino",
    result: "El pedido #1048 de Ana va en camino.",
  },
  inventory: {
    next: "orders",
    headline: "Del almacén al despacho.",
    connection: "Recibes más bolsas en la tienda. Con las existencias al día, sabes qué pedidos puedes preparar.",
    task: "Elige cuántas bolsas llegaron y actualiza las existencias.",
    action: "Registrar entrada",
    result: "Existencias actualizadas.",
  },
} as const satisfies Record<LandingModuleId, Example>;

export function getModule(id: LandingModuleId) {
  return landingModules.find(item => item.id === id)!;
}
