import {
  BoltIcon,
  LinkIcon,
  RectangleGroupIcon,
  ShareIcon,
  SparklesIcon,
  Square3Stack3DIcon,
} from "@heroicons/react/24/outline";
import { GrowthIcon } from "./StoryIcons";

export const landingNavigation = [
  { label: "Necto", target: "necto" },
  { label: "Módulos", target: "modulos" },
  { label: "Beneficios", target: "beneficios" },
  { label: "Cómo funciona", target: "como-funciona" },
  { label: "Planes", target: "planes" },
] as const;

export const landingBenefits = [
  { title: "Organización", text: "Procesos claros, información siempre a la mano.", icon: Square3Stack3DIcon, color: "#f65a12" },
  { title: "Conexión", text: "Equipos y clientes comunicados sin barreras.", icon: LinkIcon, color: "#139abb" },
  { title: "Automatización", text: "Menos tareas repetitivas, más valor humano.", icon: SparklesIcon, color: "#7055fa" },
  { title: "Eficiencia", text: "Respuestas rápidas y decisiones oportunas.", icon: BoltIcon, color: "#ce8505" },
  { title: "Centralización", text: "Una fuente confiable para todo tu negocio.", icon: ShareIcon, color: "#168a6c" },
  { title: "Crecimiento", text: "Datos claros para impulsar cada oportunidad.", icon: GrowthIcon, color: "#1555c2" },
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
