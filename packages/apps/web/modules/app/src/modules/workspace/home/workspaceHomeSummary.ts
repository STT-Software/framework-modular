import type { Business } from "@/modules/businesses";

export type ModulesCardDestination =
  | { kind: "edit"; businessId: string }
  | { kind: "directory" }
  | { kind: "new" };

export interface WorkspaceHomeSummary {
  totalBusinesses: number;
  activeCount: number;
  pausedCount: number;
  uniqueModuleCount: number;
  primaryBusiness: Business | null;
  hasBusinesses: boolean;
  completedSteps: number;
  totalSteps: 3;
  headerStatusLabel: string;
  modulesDestination: ModulesCardDestination;
  readiness: {
    tone: "active" | "pending";
    title: string;
    subtitle: string;
  };
}

const VALID_FIRST_NAME = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,20}$/;

/**
 * Extracts a concise greeting name from a SuperAdmin username.
 * Returns null for emails, blank values, or non-alphabetic identifiers.
 */
export function extractFirstName(username?: string | null): string | null {
  const trimmed = username?.trim() ?? "";
  if (!trimmed || trimmed.includes("@")) return null;

  const [firstSegment] = trimmed.split(/[\s._-]+/).filter(Boolean);
  if (!firstSegment || !VALID_FIRST_NAME.test(firstSegment)) return null;

  return firstSegment.charAt(0).toUpperCase() + firstSegment.slice(1);
}

/**
 * Derives operational metrics, setup progress, card destinations, and readiness copy
 * for the Workspace Home screen from real BusinessesStore data.
 */
export function buildWorkspaceHomeSummary(
  items: readonly Business[],
  count: number | null,
  switcherTotal: number,
  isPortfolioLoaded = true,
): WorkspaceHomeSummary {
  const resolvedTotal = count ?? (switcherTotal > 0 ? switcherTotal : items.length);
  const totalBusinesses = Math.max(0, resolvedTotal);
  const activeCount = items.filter((business) => business.status === "active").length;
  const pausedCount = items.filter((business) => business.status === "paused").length;
  const uniqueModuleCount = new Set(items.flatMap((business) => business.modules)).size;
  const primaryBusiness = items.find((business) => business.status === "active") ?? items[0] ?? null;
  const hasBusinesses = totalBusinesses > 0;

  const completedSteps =
    (hasBusinesses ? 1 : 0) + (uniqueModuleCount > 0 ? 1 : 0) + (activeCount > 0 ? 1 : 0);

  const headerStatusLabel = hasBusinesses
    ? `${totalBusinesses} ${totalBusinesses === 1 ? "negocio" : "negocios"}`
    : "Primeros pasos";

  let modulesDestination: ModulesCardDestination;
  if (totalBusinesses === 1 && primaryBusiness) {
    modulesDestination = { kind: "edit", businessId: primaryBusiness.id };
  } else if (totalBusinesses > 1) {
    modulesDestination = { kind: "directory" };
  } else {
    modulesDestination = { kind: "new" };
  }

  let readiness: WorkspaceHomeSummary["readiness"];
  if (activeCount > 0) {
    readiness = {
      tone: "active",
      title: `Operando con ${activeCount} ${activeCount === 1 ? "negocio activo" : "negocios activos"}`,
      subtitle:
        pausedCount > 0
          ? `También tienes ${pausedCount} en pausa. Abre el directorio para gestionarlos.`
          : "Abre el directorio completo para ver fichas, editar módulos o exportar en CSV.",
    };
  } else if (totalBusinesses > 0 && !isPortfolioLoaded && items.length === 0) {
    readiness = {
      tone: "pending",
      title: `Tienes ${totalBusinesses} ${totalBusinesses === 1 ? "negocio registrado" : "negocios registrados"}`,
      subtitle: "Abre el directorio completo para ver fichas, editar módulos o exportar en CSV.",
    };
  } else if (totalBusinesses > 0) {
    readiness = {
      tone: "pending",
      title: `Tienes ${totalBusinesses} ${totalBusinesses === 1 ? "negocio" : "negocios"} en pausa`,
      subtitle: "Entra al directorio para reanudar su operación cuando estés listo.",
    };
  } else {
    readiness = {
      tone: "pending",
      title: "Tu workspace está listo para tu primer negocio",
      subtitle: "Crea tu primer espacio en pocos minutos y empieza a operar con Necto.",
    };
  }

  return {
    totalBusinesses,
    activeCount,
    pausedCount,
    uniqueModuleCount,
    primaryBusiness,
    hasBusinesses,
    completedSteps,
    totalSteps: 3,
    headerStatusLabel,
    modulesDestination,
    readiness,
  };
}
