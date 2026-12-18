import { LaunchArt, ProposalArt, SelectionArt } from "./StoryIcons";

export { landingNavigation } from "./navigation";

export const landingSteps = [
  { title: "Elige", description: "Selecciona los módulos que necesita tu negocio.", art: SelectionArt },
  { title: "Solicita", description: "Pide una propuesta con el precio de tu plan.", art: ProposalArt },
  { title: "Empieza", description: "Configura Necto con ayuda de nuestro equipo.", art: LaunchArt },
] as const;

export function getTabIndex(key: string, current: number, count: number) {
  switch (key) {
    case "ArrowRight": return (current + 1) % count;
    case "ArrowLeft": return (current - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return undefined;
  }
}
