import { expect, it } from "vitest";
import { comparison, formatValue, periodLabel, rangeError } from "./statistics";

it("counts calendar days inclusively across leap days", () => {
  expect(rangeError("2024-01-01", "2024-04-01")).toBeNull();
  expect(rangeError("2024-01-01", "2024-04-02")).toContain("92");
  expect(rangeError("2025-03-02", "2025-03-01")).toBeTruthy();
  expect(rangeError("", "2025-03-01")).toBeTruthy();
  expect(rangeError("2025-03-01", "2025-03-01")).toBeNull();
});

it("shows rate differences in points and leaves missing averages distinct from zero", () => {
  expect(comparison(25, 33.3, "%")).toBe("-8,3 pp · Antes 33,3%");
  expect(comparison(2.1, 1.8, " min")).toBe("+0,3 min · Antes 1,8 min");
  expect(comparison(0, null, "")).toBe("Sin referencia anterior");
  expect(comparison(null, 0, " min")).toBe("Antes 0 min");
  expect(formatValue(null, "%")).toBe("—");
});

it("includes both years when comparing across New Year", () => {
  expect(periodLabel({ from: "2025-12-30", to: "2026-01-03" })).toMatch(/2025.*2026/);
});
