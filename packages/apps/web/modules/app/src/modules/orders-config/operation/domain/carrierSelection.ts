import type { CarrierConfig } from "../../types";
import { CARRIERS, type Carrier } from "./carrierDirectory";

export interface CarrierPreferences {
  enabledIds: string[];
  favoriteId: string | null;
}

const VALID_CARRIER_IDS = new Set(CARRIERS.map((carrier) => carrier.id));

export const DEFAULT_CARRIER_PREFERENCES: CarrierPreferences = {
  enabledIds: CARRIERS.map((carrier) => carrier.id),
  favoriteId: "coordinadora",
};

export function carrierPreferencesFromPolicy(
  policy: { hasOwnCourier: boolean; carriers: readonly CarrierConfig[] } | null,
): CarrierPreferences {
  if (!policy) return { enabledIds: [], favoriteId: null };

  const enabled = policy.carriers.filter(carrier => carrier.enabled && VALID_CARRIER_IDS.has(carrier.id));
  const ids = new Set<string>(enabled.map(carrier => carrier.id));
  if (policy.hasOwnCourier) ids.add("propio");
  return {
    enabledIds: CARRIERS.filter(carrier => ids.has(carrier.id)).map(carrier => carrier.id),
    favoriteId: enabled.find(carrier => carrier.isDefault)?.id ?? null,
  };
}

function normalizePreferences(prefs: CarrierPreferences): CarrierPreferences {
  const enabledIds = [...new Set(prefs.enabledIds.filter(id => VALID_CARRIER_IDS.has(id)))];
  return {
    enabledIds,
    favoriteId: prefs.favoriteId && enabledIds.includes(prefs.favoriteId) ? prefs.favoriteId : null,
  };
}

export function getEnabledCarriers(prefs: CarrierPreferences): Carrier[] {
  const enabledSet = new Set(prefs.enabledIds);
  return CARRIERS.filter(carrier => enabledSet.has(carrier.id));
}

export function getFavoriteCarrier(prefs: CarrierPreferences): Carrier | null {
  if (!prefs.favoriteId) return null;
  if (!prefs.enabledIds.includes(prefs.favoriteId)) return null;
  return CARRIERS.find((carrier) => carrier.id === prefs.favoriteId) ?? null;
}

export function getDefaultCarrier(prefs: CarrierPreferences): Carrier | null {
  return getFavoriteCarrier(prefs) ?? getEnabledCarriers(prefs)[0] ?? null;
}

export function toggleCarrierEnabled(
  prefs: CarrierPreferences,
  carrierId: string,
): { ok: true; value: CarrierPreferences } | { ok: false; error: string } {
  if (!VALID_CARRIER_IDS.has(carrierId)) {
    return { ok: false, error: "La transportadora seleccionada no es válida." };
  }

  const current = normalizePreferences(prefs);
  const isEnabled = current.enabledIds.includes(carrierId);

  if (isEnabled) {
    const enabledIds = current.enabledIds.filter((id) => id !== carrierId);
    const favoriteId =
      current.favoriteId === carrierId ? null : current.favoriteId;
    return { ok: true, value: { enabledIds, favoriteId } };
  }

  const enabledIds = CARRIERS.map((carrier) => carrier.id).filter(
    (id) => id === carrierId || current.enabledIds.includes(id),
  );
  return {
    ok: true,
    value: {
      enabledIds,
      favoriteId: current.favoriteId,
    },
  };
}

export function setFavoriteCarrier(
  prefs: CarrierPreferences,
  carrierId: string | null,
): CarrierPreferences {
  const current = normalizePreferences(prefs);
  if (carrierId === null) {
    return {
      enabledIds: current.enabledIds,
      favoriteId: null,
    };
  }
  if (!VALID_CARRIER_IDS.has(carrierId)) return current;

  const enabledIds = current.enabledIds.includes(carrierId)
    ? current.enabledIds
    : CARRIERS.map((carrier) => carrier.id).filter(
        (id) => id === carrierId || current.enabledIds.includes(id),
      );

  return {
    enabledIds,
    favoriteId: carrierId,
  };
}
