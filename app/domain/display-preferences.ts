export const COLOR_THEMES = [
  { id: "lime", label: "Lime", color: "#c6ff4a", rgb: "198,255,74" },
  { id: "peach", label: "Peach", color: "#f0a37d", rgb: "240,163,125" },
  { id: "sky", label: "Sky Blue", color: "#66c7ff", rgb: "102,199,255" },
  { id: "violet", label: "Soft Violet", color: "#d59cff", rgb: "213,156,255" },
  { id: "red", label: "Gym Red", color: "#ff8d8d", rgb: "255,141,141" },
  { id: "teal", label: "Teal", color: "#43d9c3", rgb: "67,217,195" },
  { id: "amber", label: "Amber", color: "#ffbf5a", rgb: "255,191,90" },
  { id: "rose", label: "Rose", color: "#ff8eac", rgb: "255,142,172" },
] as const;
export type ColorTheme = (typeof COLOR_THEMES)[number]["id"];
/** The muscles follow the accent unless you pick another color. Gold is what everyone had before v218. */
export const MUSCLE_COLORS = ["theme", "gold", ...COLOR_THEMES.map((theme) => theme.id)] as ["theme", "gold", ...ColorTheme[]];
export type MuscleColor = (typeof MUSCLE_COLORS)[number];
export const WEEKLY_CARD_OPTIONS = [
  { id: "strength", label: "Strength" }, { id: "run", label: "Runs" },
  { id: "ruck", label: "Rucks" }, { id: "water_polo", label: "Water polo" },
  { id: "circuit", label: "Circuits" }, { id: "swim", label: "Swimming" },
  { id: "bike", label: "Cycling" }, { id: "row", label: "Rowing" },
  { id: "walk", label: "Walking" }, { id: "hike", label: "Hiking" },
  { id: "soccer", label: "Soccer" }, { id: "grappling", label: "Grappling" },
  { id: "yoga", label: "Yoga" }, { id: "mobility", label: "Mobility" },
  { id: "force", label: "FORCE" }, { id: "hyrox", label: "HYROX" }, { id: "other", label: "Other activities" },
] as const;
export type WeeklyCard = (typeof WEEKLY_CARD_OPTIONS)[number]["id"];
export const DEFAULT_WEEKLY_CARDS: WeeklyCard[] = ["strength", "run", "ruck", "circuit"];
export const PROGRESS_SECTION_OPTIONS = [
  { id: "weekly", label: "Last 7 days" }, { id: "coverage", label: "Muscles" },
  { id: "balance", label: "Best lifts" }, { id: "bodyweight", label: "Bodyweight" },
  { id: "trends", label: "Exercise trends" }, { id: "benchmarks", label: "Tests" },
  { id: "activities", label: "Activity history" }, { id: "waist", label: "Waist tracking" },
  { id: "monthly", label: "Month summary" }, { id: "calendar", label: "Training calendar" },
] as const;
export type ProgressSection = (typeof PROGRESS_SECTION_OPTIONS)[number]["id"];
export const DEFAULT_PROGRESS_SECTIONS: ProgressSection[] = ["weekly", "coverage", "bodyweight", "trends"];
/** The cards of the Lifts page, in the order they come unless you moved them. */
export const LIFTS_SECTIONS = ["trends", "balance", "coverage", "benchmarks"] as const satisfies readonly ProgressSection[];
export type LiftsSection = (typeof LIFTS_SECTIONS)[number];
/** Your order first; anything it does not name keeps its usual place at the end. */
export const liftsOrder = (saved?: readonly LiftsSection[]): LiftsSection[] => [...new Set([...(saved ?? []).filter((id) => LIFTS_SECTIONS.includes(id)), ...LIFTS_SECTIONS])];
export function toggleChoice<T extends string>(current: readonly T[], value: T, selected: boolean): T[] {
  return selected ? [...new Set([...current, value])] : current.filter(item => item !== value);
}
