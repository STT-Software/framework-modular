import {
  BoltIcon,
  LinkIcon,
  RectangleGroupIcon,
  ShareIcon,
  SparklesIcon,
  Square3Stack3DIcon,
} from "@heroicons/react/24/outline";
import { GrowthIcon } from "./StoryIcons";

export { landingNavigation } from "./navigation";

export const landingBenefits = [
  { title: "Pedidos visibles", text: "Consulta qué está en preparación y qué salió a reparto.", icon: Square3Stack3DIcon, color: "#f65a12" },
  { title: "Seguimiento", text: "Asigna un responsable y deja anotada la próxima acción.", icon: LinkIcon, color: "#139abb" },
  { title: "Reservas en línea", text: "Comparte un enlace para que tus clientes elijan su horario.", icon: SparklesIcon, color: "#7055fa" },
  { title: "Turnos en vivo", text: "Llama al siguiente cliente y revisa los tiempos de espera.", icon: BoltIcon, color: "#ce8505" },
  { title: "Accesos por rol", text: "Define qué puede hacer cada persona en su área.", icon: ShareIcon, color: "#168a6c" },
  { title: "Resultados", text: "Revisa los pedidos entregados y los pagos pendientes.", icon: GrowthIcon, color: "#1555c2" },
] as const;

export const landingSteps = [
  {
    title: "Descubrimos tu operación",
    description: "Revisamos cómo trabaja tu equipo, qué herramientas usa y dónde se le va más tiempo.",
    shortTitle: "Descubrimos",
    icon: RectangleGroupIcon,
    color: "#ba4e39",
  },
  {
    title: "Conectamos lo esencial",
    description: "Elige los módulos que necesitas para empezar y reúne la información que usa tu equipo.",
    shortTitle: "Conectamos",
    icon: LinkIcon,
    color: "#167fa1",
  },
  {
    title: "Activamos tus flujos",
    description: "Configura tus módulos para que el equipo pueda atender solicitudes y darles seguimiento.",
    shortTitle: "Activamos",
    icon: BoltIcon,
    color: "#7456cf",
  },
  {
    title: "Mejoras con visibilidad",
    description: "La operación gana contexto para priorizar oportunidades y seguir creciendo.",
    shortTitle: "Mejoras",
    icon: GrowthIcon,
    color: "#21a980",
  },
] as const;

export const initialLandingStep = landingSteps.length - 1;

export function landingStepProgress(index: number) {
  return (index + 1) / landingSteps.length * 100;
}

export function getTabIndex(key: string, current: number, count: number) {
  switch (key) {
    case "ArrowRight": return (current + 1) % count;
    case "ArrowLeft": return (current - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return undefined;
  }
}
