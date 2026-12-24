import type { AppSettings, TrainingState, WorkoutSession } from "./training-types";

export function activeSplitTemplates(state: TrainingState): WorkoutSession[] {
  const ids = state.settings.splitRotation?.templateIds ?? [];
  if (!ids.length) return [];
  const byId = new Map(
    state.workouts
      .filter((workout) => workout.status === "planned" && Boolean(workout.isTemplate))
      .map((workout) => [workout.id, workout]),
  );
  const seen = new Set<string>();
  const ordered: WorkoutSession[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const template = byId.get(id);
    if (!template) continue;
    seen.add(id);
    ordered.push(template);
  }
  return ordered;
}

export function nextSplitTemplate(
  state: TrainingState,
): { template: WorkoutSession; index: number; total: number } | null {
  const list = activeSplitTemplates(state);
  if (!list.length) return null;
  const lastId = state.settings.splitRotation?.lastCompletedTemplateId ?? null;
  const lastIndex = lastId ? list.findIndex((item) => item.id === lastId) : -1;
  const nextIndex = lastIndex >= 0 ? (lastIndex + 1) % list.length : 0;
  return { template: list[nextIndex]!, index: nextIndex, total: list.length };
}

export function advanceSplitRotation(
  settings: AppSettings,
  completedTemplateId: string | undefined,
  now: string,
): AppSettings {
  if (!completedTemplateId || !settings.splitRotation?.templateIds.includes(completedTemplateId)) {
    return settings;
  }
  return {
    ...settings,
    splitRotation: {
      ...settings.splitRotation,
      lastCompletedTemplateId: completedTemplateId,
      updatedAt: now,
    },
  };
}

export function removeTemplateFromRotation(
  settings: AppSettings,
  templateId: string,
  now: string,
): AppSettings {
  const rotation = settings.splitRotation;
  if (!rotation) return settings;
  const hadId = rotation.templateIds.includes(templateId);
  const wasLast = rotation.lastCompletedTemplateId === templateId;
  if (!hadId && !wasLast) return settings;
  const templateIds = rotation.templateIds.filter((id) => id !== templateId);
  // Deleting the workout just done must not restart the split: its neighbour before it becomes "last done".
  const before = rotation.templateIds[rotation.templateIds.indexOf(templateId) - 1] ?? null;
  return {
    ...settings,
    splitRotation: {
      templateIds,
      lastCompletedTemplateId: wasLast ? before : rotation.lastCompletedTemplateId,
      updatedAt: now,
    },
  };
}
