export interface Carrier {
  id: string;
  name: string;
  logo?: string;

  logoBackground?: "dark";
}

export const CARRIERS: Carrier[] = [
  { id: "propio", name: "Envío propio" },
  {
    id: "servientrega",
    name: "Servientrega",
    logo: "/images/order-carriers/servientrega-seeklogo.png",
  },
  {
    id: "coordinadora",
    name: "Coordinadora",
    logo: "/images/order-carriers/coordinadora-seeklogo.png",
  },
  {
    id: "interrapidisimo",
    name: "Inter Rapidísimo",
    logo: "/images/order-carriers/interrapidisimo-logo.webp",
    logoBackground: "dark",
  },
  {
    id: "envia",
    name: "Envía",
    logo: "/images/order-carriers/envia-mensajeria-seeklogo.png",
  },
  {
    id: "tcc",
    name: "TCC",
    logo: "/images/order-carriers/tcc-seeklogo.png",
  },
  {
    id: "deprisa",
    name: "Deprisa",
  },
  {
    id: "domina",
    name: "Domina",
  },
];

export function carrierLabel(name: string) {
  return name === "own_courier" ? "Envío propio" : name;
}

export function trackingLabel(tracking: string) {
  return tracking.startsWith("SIN-GUIA-") ? "Sin guía" : "Guía " + tracking;
}

const normalizeName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();

export function carrierById(id: string): Carrier | undefined {
  const needle = id.trim().toLowerCase();
  if (!needle) return undefined;
  return CARRIERS.find((carrier) => carrier.id === needle);
}

export function carrierByName(name: string): Carrier | undefined {
  const needle = normalizeName(name ?? "");
  if (!needle) return undefined;
  return CARRIERS.find(
    (carrier) => normalizeName(carrier.name) === needle || carrier.id === needle,
  );
}
