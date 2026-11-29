import type { MuscleCoverage } from "../domain/training-coverage";

export const COVERAGE_LEVELS = [
  { color: "#303438", label: "0" },
  { color: "#806039", label: "under 4" },
  { color: "#b98b42", label: "4–<7" },
  { color: "#e6b958", label: "7–<10" },
  { color: "#ffe3a3", label: "10+" },
] as const;

export const coverageColor = (entry: MuscleCoverage) => {
  const sets = entry.effectiveSets;
  return COVERAGE_LEVELS[sets <= 0 ? 0 : sets < 4 ? 1 : sets < 7 ? 2 : sets < 10 ? 3 : 4].color;
};
