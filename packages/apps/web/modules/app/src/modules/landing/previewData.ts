import {
  ArchiveBoxIcon,
  CalendarDaysIcon,
  ChartBarSquareIcon,
  ClockIcon,
  ShoppingBagIcon,
  TicketIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

const iconDirectory = "/images/landing/platform";

export const dashboardView = { id: "dashboard", label: "Dashboard", icon: ChartBarSquareIcon, artwork: `${iconDirectory}/dashboard.svg` } as const;

export const landingModules = [
  { id: "referrals", label: "Referidos", icon: UserGroupIcon, artwork: `${iconDirectory}/referidos.svg`, description: "Organiza las recomendaciones de tus clientes." },
  { id: "appointments", label: "Citas", icon: CalendarDaysIcon, artwork: `${iconDirectory}/citas.svg`, description: "Consulta las citas de tu negocio en un solo lugar." },
  { id: "orders", label: "Pedidos", icon: ShoppingBagIcon, artwork: `${iconDirectory}/pedidos.svg`, description: "Consulta el estado de cada pedido." },
  { id: "scheduling", label: "Agendamiento", icon: ClockIcon, artwork: `${iconDirectory}/agendamiento.svg`, description: "Revisa los horarios y la disponibilidad de tu equipo." },
  { id: "queues", label: "Turnos", icon: TicketIcon, artwork: `${iconDirectory}/turnos.svg`, description: "Organiza la atención de quienes están esperando." },
  { id: "inventory", label: "Inventario", icon: ArchiveBoxIcon, artwork: `${iconDirectory}/inventario.svg`, description: "Consulta las existencias de tus productos." },
] as const;

export type LandingModuleId = (typeof landingModules)[number]["id"];
export type LandingViewId = typeof dashboardView.id | LandingModuleId;

type DemoTone = "violet" | "coral" | "mint" | "cyan";
type DemoMetric = { label: string; value: string; tone: DemoTone };
type DemoRow = {
  name: string;
  detail: string;
  status: string;
  tone: DemoTone;
};

type DemoModule = {
  heading: string;
  description: string;
  metrics: readonly DemoMetric[];
  listTitle: string;
  rows: readonly DemoRow[];
};

export const dashboardMetrics: readonly DemoMetric[] = [
  { label: "Clientes", value: "1.284", tone: "coral" },
  { label: "Crecimiento", value: "+24%", tone: "cyan" },
  { label: "Pedidos", value: "42", tone: "violet" },
];

export const dashboardAppointments = [
  { time: "10:30", name: "Sofía López", tone: "coral" },
  { time: "12:00", name: "Andrés Gil", tone: "cyan" },
  { time: "15:30", name: "Laura Díaz", tone: "violet" },
] as const;

export const platformOrders = [
  { number: "#2841", status: "En preparación", amount: "$48.000" },
  { number: "#2842", status: "Listo para entrega", amount: "$72.000" },
  { number: "#2843", status: "Confirmado", amount: "$36.000" },
] as const;

export const platformWeek = [
  { day: "L", date: "12" },
  { day: "M", date: "13" },
  { day: "M", date: "14" },
  { day: "J", date: "15" },
  { day: "V", date: "16" },
] as const;

export const demoModules: Record<LandingModuleId, DemoModule> = {
  referrals: {
    heading: "Referidos",
    description: "Recomendaciones y nuevos contactos",
    metrics: [
      { label: "Referidos", value: "28", tone: "violet" },
      { label: "Confirmados", value: "16", tone: "mint" },
      { label: "Por revisar", value: "12", tone: "coral" },
    ],
    listTitle: "Referidos recientes",
    rows: [
      { name: "Ana Violeta", detail: "Referida por Sofía Mora", status: "Confirmado", tone: "mint" },
      { name: "Daniel Sol", detail: "Referido por Leo Ríos", status: "Por revisar", tone: "coral" },
      { name: "Julia Paz", detail: "Referida por Camila Luna", status: "Confirmado", tone: "mint" },
    ],
  },
  appointments: {
    heading: "Citas",
    description: "Seguimiento de citas de hoy y los próximos días",
    metrics: [
      { label: "Hoy", value: "12", tone: "violet" },
      { label: "Confirmadas", value: "9", tone: "mint" },
      { label: "Por confirmar", value: "3", tone: "coral" },
    ],
    listTitle: "Próximas citas",
    rows: [
      { name: "Consulta inicial", detail: "09:00 · Ana Violeta", status: "Confirmada", tone: "mint" },
      { name: "Sesión de seguimiento", detail: "10:30 · Daniel Sol", status: "Por confirmar", tone: "coral" },
      { name: "Asesoría", detail: "14:00 · Julia Paz", status: "Confirmada", tone: "mint" },
    ],
  },
  orders: {
    heading: "Pedidos",
    description: "Seguimiento de pedidos y entregas",
    metrics: [
      { label: "Pedidos", value: "46", tone: "violet" },
      { label: "En camino", value: "12", tone: "coral" },
      { label: "Entregados", value: "34", tone: "mint" },
    ],
    listTitle: "Pedidos recientes",
    rows: [
      { name: "Pedido #1048", detail: "Ana Violeta · 2 productos", status: "En camino", tone: "coral" },
      { name: "Pedido #1047", detail: "Daniel Sol · 1 producto", status: "Entregado", tone: "mint" },
      { name: "Pedido #1046", detail: "Julia Paz · 3 productos", status: "Entregado", tone: "mint" },
    ],
  },
  scheduling: {
    heading: "Agendamiento",
    description: "Horarios y disponibilidad del equipo",
    metrics: [
      { label: "Horas disponibles", value: "18", tone: "violet" },
      { label: "Reservas", value: "8", tone: "mint" },
      { label: "Recordatorios", value: "5", tone: "coral" },
    ],
    listTitle: "Disponibilidad de esta semana",
    rows: [
      { name: "09:00", detail: "Equipo · Lunes", status: "Disponible", tone: "mint" },
      { name: "10:30", detail: "Equipo · Miércoles", status: "Reservado", tone: "violet" },
      { name: "14:00", detail: "Equipo · Viernes", status: "Disponible", tone: "mint" },
    ],
  },
  queues: {
    heading: "Turnos",
    description: "Actividad de tus filas de atención",
    metrics: [
      { label: "En espera", value: "5", tone: "coral" },
      { label: "En atención", value: "3", tone: "violet" },
      { label: "Atendidos", value: "24", tone: "mint" },
    ],
    listTitle: "Fila de atención",
    rows: [
      { name: "Turno A-031", detail: "Atención general", status: "En atención", tone: "violet" },
      { name: "Turno A-032", detail: "Atención general", status: "En espera", tone: "coral" },
      { name: "Turno B-012", detail: "Asesorías", status: "Atendido", tone: "mint" },
    ],
  },
  inventory: {
    heading: "Inventario",
    description: "Resumen de productos y existencias",
    metrics: [
      { label: "Productos", value: "54", tone: "violet" },
      { label: "Existencias bajas", value: "7", tone: "coral" },
      { label: "Movimientos", value: "19", tone: "mint" },
    ],
    listTitle: "Productos del inventario",
    rows: [
      { name: "Cuaderno Atlas", detail: "Papel · 28 unidades", status: "Disponible", tone: "mint" },
      { name: "Bolsa Nube", detail: "Accesorios · 3 unidades", status: "Existencia baja", tone: "coral" },
      { name: "Estuche Río", detail: "Accesorios · 18 unidades", status: "Disponible", tone: "mint" },
    ],
  },
};

export const sampleThreads = [
  { id: "mariana", name: "Mariana Ortiz", initials: "MO", snippet: "Hola, quisiera agendar una cita", time: "Ahora", status: "Nuevo", tone: "coral" },
  { id: "carlos", name: "Carlos Vélez", initials: "CV", snippet: "Perfecto, muchas gracias", time: "10:42", status: "En atención", tone: "cyan" },
  { id: "ana", name: "Ana Torres", initials: "AT", snippet: "¿Mi pedido ya está listo?", time: "09:18", status: "Seguimiento", tone: "violet" },
] as const;

export const sampleMessages = [
  { own: false, text: "Hola, ¿mi pedido ya está listo para recoger? Mi número de orden es el 2841.", time: "10:45" },
  { own: true, text: "¡Hola, Ana! Claro, con gusto te ayudamos. Permíteme revisar la información.", time: "10:46" },
] as const;
