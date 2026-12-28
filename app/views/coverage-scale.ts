import type { ColorTheme } from "../domain/display-preferences";
import type { MuscleCoverage } from "../domain/training-coverage";
import type { AppSettings } from "../domain/training-types";

const LABELS = ["0", "under 4", "4–<7", "7–<10", "10+"] as const;
const NONE = "#303438";
/** Four even steps of brightness for each accent, from a few sets to many, so more always looks brighter. */
const STEPS: Record<ColorTheme | "gold", readonly [string, string, string, string]> = {
  gold: ["#806039", "#b98b42", "#e6b958", "#ffe3a3"],
  lime: ["#536d16", "#668814", "#8fbd1d", "#c9ee8c"],
  peach: ["#ac4400", "#c94f00", "#f68a51", "#ffd3bd"],
  sky: ["#0069a6", "#0085d3", "#29b7fc", "#b9e5ff"],
  violet: ["#844bab", "#9956c6", "#c78ef1", "#ead4fd"],
  red: ["#b23a41", "#cd424b", "#fb8081", "#ffcfcd"],
  teal: ["#00725f", "#009980", "#00c9b0", "#b3ece0"],
  amber: ["#955500", "#b36600", "#e09c19", "#f5d9b2"],
  rose: ["#af3961", "#c9416f", "#f77fa0", "#ffced9"],
};
export type CoverageLevel = { color: string; label: string };
const levelsOf = (color: ColorTheme | "gold"): readonly CoverageLevel[] => LABELS.map((label, index) => ({ label, color: index ? STEPS[color][index - 1]! : NONE }));

export const COVERAGE_LEVELS = levelsOf("gold");
/** The colors you picked for the muscles, or those of the app accent. */
export const coverageLevels = ({ muscleColor = "theme", colorTheme = "lime" }: Pick<AppSettings, "muscleColor" | "colorTheme">) => levelsOf(muscleColor === "theme" ? colorTheme : muscleColor);

export const coverageColor = (entry: MuscleCoverage, levels: readonly CoverageLevel[] = COVERAGE_LEVELS) => {
  const sets = entry.effectiveSets;
  return levels[sets <= 0 ? 0 : sets < 4 ? 1 : sets < 7 ? 2 : sets < 10 ? 3 : 4]!.color;
};
