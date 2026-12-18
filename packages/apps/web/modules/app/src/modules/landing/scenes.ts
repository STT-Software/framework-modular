import type { LandingModuleId } from "./previewData";

export const stories = [
  {
    id: "orders", name: "Pedidos", title: "Pedido #1048", customer: "Ana Violeta", initials: "AV",
    question: "¿Ya salió mi pedido?", action: "Marcar en camino", result: "Pedido en camino",
    detail: "Ana Violeta · 2 productos", reply: "¡Sí, Ana! Tu pedido #1048 ya va en camino.",
  },
  {
    id: "scheduling", name: "Agenda", title: "Nueva reserva", customer: "Sofía López", initials: "SL",
    question: "¿Hay cita el miércoles?", action: "Reservar horario", result: "Horario reservado",
    detail: "Miércoles 14 · 10:30", reply: "¡Listo! Tu cita quedó reservada para el miércoles a las",
  },
  {
    id: "queues", name: "Turnos", title: "Fila de atención", customer: "Daniel Sol", initials: "DS",
    question: "¿Qué turno sigue?", action: "Llamar al siguiente", result: "Turno A-031 llamado",
    detail: "Atención general · Módulo 2", reply: "Es tu turno, Daniel. Puedes pasar al módulo 2 con el A-031.",
  },
] as const satisfies readonly {
  id: LandingModuleId; name: string; title: string; customer: string; initials: string;
  question: string; action: string; result: string; detail: string; reply: string;
}[];
