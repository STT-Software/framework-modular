import type { Profile } from "./api/onboardingApi";
import { AFTER_ONBOARDING_PATH, SOURCE_STEP_PATH } from "./paths";

/** Only the API decides completion. Both skipping and answering the survey work without a personal phone. */
export function nextOnboardingPath(profile: Pick<Profile, "completed">): string {
  return profile.completed ? AFTER_ONBOARDING_PATH : SOURCE_STEP_PATH;
}

/** Qué muestra `/welcome`: la intro animada (solo la primera vez) o la pantalla de carga «El cruce». */
export type WelcomeMode = "intro" | "loader";

/**
 * Decisión de `/welcome` con el perfil fresco del servicio. La intro solo la ve quien no la ha visto ni completó el
 * perfil (el servicio ya cuenta como vista a quien guardó un teléfono). Sin perfil (la consulta falló) se va a la
 * pantalla de carga, que lleva al paso donde se ven el error y «Reintentar».
 */
export function welcomeMode(profile: Pick<Profile, "introSeen" | "completed"> | null): WelcomeMode {
  if (!profile) return "loader";
  return profile.introSeen || profile.completed ? "loader" : "intro";
}

/** Pide el perfil (por ejemplo `ensureLoaded({ maxAgeMs: 0 })`) y decide; un error nunca muestra la intro. */
export async function resolveWelcomeMode(loadProfile: () => Promise<Profile>): Promise<WelcomeMode> {
  try {
    return welcomeMode(await loadProfile());
  } catch {
    return "loader";
  }
}
