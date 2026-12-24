import type { TrainingContextEntry } from "./training-types";

/** Physical stress outside workouts. Context for the coach only: it never adds sets, volume, distance or streak days. */
export const CONTEXT_CATEGORIES = [
  ["field_exercise", "Field exercise"],
  ["unit_pt", "Unit PT"],
  ["limited_sleep", "Limited sleep"],
  ["travel", "Travel"],
  ["heavy_work", "Heavy work"],
  ["adverse_conditions", "Adverse conditions"],
] as const;

const labels = new Map<string, string>(CONTEXT_CATEGORIES);
/** An unknown category from a newer version is still shown, not dropped. */
export const contextLabels = (entry: Pick<TrainingContextEntry, "categories">) =>
  entry.categories.map((id) => labels.get(id) ?? id.replaceAll("_", " "));

export const visibleContext = (entries: readonly TrainingContextEntry[] = []) =>
  entries.filter((entry) => !entry.deletedAt).sort((a, b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start) || a.id.localeCompare(b.id));

/** Entries that touch the brief window, oldest first. Future entries belong in the schedule, not here. */
export const contextInWindow = (entries: readonly TrainingContextEntry[] | undefined, from: string, today: string) =>
  visibleContext(entries).filter((entry) => entry.start <= today && entry.end >= from).reverse();

export function contextBriefLines(entries: readonly TrainingContextEntry[]): string {
  return entries.map((entry) => {
    const dates = entry.start === entry.end ? entry.start : `${entry.start} to ${entry.end}`;
    const note = entry.note.trim().replace(/\s+/g, " ");
    return `- ${dates}${entry.hours ? ` (${entry.hours} h)` : ""}: ${contextLabels(entry).join(", ") || "Other physical load"}${note ? `\n  Note: ${note}` : ""}`;
  }).join("\n");
}
