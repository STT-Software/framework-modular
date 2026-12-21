export type PeriodChoice = "today" | "yesterday" | "7d" | "30d" | "custom";

export function rangeError(from: string, to: string): string | null {
  if (!from || !to) return "Elige las dos fechas del período.";
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (!Number.isInteger(days) || days < 1) return "La fecha final debe ser igual o posterior a la inicial.";
  if (days > 92) return "Elige un período de hasta 92 días.";
  return null;
}

const number = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
export const formatValue = (n: number | null, unit = "") => n === null ? "—" : number.format(n) + unit;
export function comparison(current: number | null, previous: number | null, unit: "" | " min" | "%") {
  if (previous === null) return "Sin referencia anterior";
  if (current === null) return "Antes " + formatValue(previous, unit);
  const delta = Math.round((current - previous) * 10) / 10;
  const difference = delta === 0 ? "Sin cambio" : (delta > 0 ? "+" : "") + formatValue(delta, unit === "%" ? " pp" : unit);
  return difference + " · Antes " + formatValue(previous, unit);
}

const day = new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "numeric", month: "short" });
const fullDay = new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
export const shortDay = (value: string) => day.format(new Date(value));
export const periodLabel = ({ from, to }: { from: string; to: string }) => {
  const last = fullDay.format(new Date(to));
  if (from === to) return last;
  return (from.slice(0, 4) === to.slice(0, 4) ? shortDay(from) : fullDay.format(new Date(from))) + " – " + last;
};
export const hourLabel = (hour: number) => String(hour).padStart(2, "0") + ":00";
