import type { LandingViewId } from "./previewData";

export const scenes = [
  {
    id: "dashboard", label: "Necto", title: "Tu negocio,", accent: "conectado.",
    description: "Con Necto, tu equipo gestiona pedidos, citas y turnos desde un solo lugar y sabe a quién atender en cada momento.",
    heading: "Una vista de tu día", detail: "Revisa la actividad del negocio y pasa de una conversación a un pedido sin perder el contexto del cliente.",
  },
  {
    id: "orders", label: "Pedidos", title: "Cada pedido,", accent: "paso a paso.",
    description: "Pasa de la primera pregunta al pedido confirmado. Coordina la preparación, el cobro y la entrega.",
    heading: "Del chat a la entrega", detail: "Consulta el pedido, identifica quién lo atiende y revisa el estado del pago antes de despachar.",
  },
  {
    id: "scheduling", label: "Agenda", title: "Tus citas,", accent: "en orden.",
    description: "Comparte tu disponibilidad y deja que cada cliente elija el servicio, el profesional y la hora de su cita.",
    heading: "Una agenda compartida", detail: "Consulta los horarios disponibles y las reservas de cada profesional para organizar el día del equipo.",
  },
  {
    id: "queues", label: "Turnos", title: "Cada cliente,", accent: "a su turno.",
    description: "Organiza las filas, llama al siguiente cliente y consulta cuánto tiempo lleva esperando cada persona.",
    heading: "De la fila a la atención", detail: "Revisa los turnos pendientes, distribuye la atención y usa los tiempos de espera para detectar dónde hace falta apoyo.",
  },
] as const satisfies readonly {
  id: LandingViewId; label: string; title: string; accent: string;
  description: string; heading: string; detail: string;
}[];

export type Scene = (typeof scenes)[number];
