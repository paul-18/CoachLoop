import { UNDO_MS } from "../domain/undo-time";
import { useRef } from "react";
import { toast } from "sonner";
import { sanitizeActivityForTypeChange } from "../domain/activity-logging";
import { validMeasurementDate } from "../domain/training-workflow";
import { coverageExerciseKey, type MuscleGroup } from "../domain/training-coverage";
import { localDate, uid, type BodyweightEntry, type CustomExerciseEntry, type Unit, type TrainingState, type CardioEntry, type StreakBreak, type TrainingContextEntry, type WaistEntry } from "../domain/training-types";
import { formatDate } from "../views/shared";
import type { useTrainingPersistence } from "../persistence/use-training-persistence";

export function restoreDeletedBodyweight(
  entries: readonly BodyweightEntry[],
  deletedEntry: BodyweightEntry,
  now = new Date().toISOString(),
): { entries: BodyweightEntry[]; restored: boolean } {
  if (entries.some((item) => item.date === deletedEntry.date || item.id === deletedEntry.id)) {
    return { entries: [...entries], restored: false };
  }
  return {
    entries: [...entries, { ...deletedEntry, updatedAt: now }],
    restored: true,
  };
}

/** Puts back what a weigh-in replaced. Null when that weigh-in, or a day it came from, was changed since. */
export function undoReplacedBodyweight(
  state: TrainingState,
  saved: BodyweightEntry,
  before: readonly BodyweightEntry[],
  now = new Date().toISOString(),
): TrainingState | null {
  const current = state.bodyweightEntries.find((item) => item.id === saved.id);
  const others = state.bodyweightEntries.filter((item) => item.id !== saved.id);
  if (!current || current.updatedAt !== saved.updatedAt || current.date !== saved.date) return null;
  if (before.some((old) => others.some((item) => item.id === old.id || item.date === old.date))) return null;
  const deletedIds = (state.deletedBodyweightIds ?? []).filter((id) => !before.some((old) => old.id === id));
  return {
    ...state,
    bodyweightEntries: [...others, ...before.map((old) => ({ ...old, updatedAt: now }))],
    deletedBodyweightIds: deletedIds.length ? deletedIds : undefined,
  };
}

/** One entry a day. Deleted ones stay marked, so an old backup cannot bring them back. */
export const withWaistEntry = (entries: readonly WaistEntry[], entry: WaistEntry, replaceId?: string): WaistEntry[] => [
  ...entries.filter((item) => item.id !== entry.id && item.id !== replaceId && (item.date !== entry.date || Boolean(item.deletedAt))),
  entry,
];

export function useProgressActions({ setState, demoActive = false, logEpochRef }: Pick<ReturnType<typeof useTrainingPersistence>, "setState"> & { demoActive?: boolean; logEpochRef?: { current: number } }) {
  const demoActiveRef = useRef(demoActive);
  demoActiveRef.current = demoActive;
  const logBodyweight = (weight: number, unit: Unit, date: string, editingId?: string) => {
    if (!validMeasurementDate(date) || date > localDate()) return toast.error("Use a valid date that is not in the future");
    const updatedAt = new Date().toISOString();
    const wasDemo = demoActiveRef.current, epoch = logEpochRef?.current ?? 0;
    const change: { saved?: BodyweightEntry; replaced?: BodyweightEntry; before: BodyweightEntry[] } = { before: [] };
    setState((current) => {
      const existingByDate = current.bodyweightEntries.find((entry) => entry.date === date);
      const id = editingId ?? existingByDate?.id ?? uid("bodyweight");
      const entry = { id, date, weight, unit, updatedAt };
      const same = existingByDate?.weight === weight && existingByDate.unit === unit;
      change.saved = entry;
      change.replaced = existingByDate && existingByDate.id !== editingId && !same ? existingByDate : undefined;
      change.before = current.bodyweightEntries.filter((item) => item.id === id || item.date === date);
      const replacedIds = current.bodyweightEntries
        .filter((item) => item.id !== id && (item.id === editingId || item.date === date))
        .map((item) => item.id);
      const filtered = current.bodyweightEntries.filter((item) => item.id !== editingId && item.date !== date);
      const nextDeletedIds = [...new Set([...(current.deletedBodyweightIds ?? []).filter((d) => d !== id), ...replacedIds])];
      return {
        ...current,
        bodyweightEntries: [...filtered, entry],
        ...(nextDeletedIds.length ? { deletedBodyweightIds: nextDeletedIds } : { deletedBodyweightIds: undefined }),
      };
    });
    const { saved, replaced, before } = change;
    if (saved && replaced) {
      const toastId = toast.success(`Replaced ${replaced.weight} ${replaced.unit} on ${formatDate(date)}`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
        toast.dismiss(toastId);
        if (demoActiveRef.current !== wasDemo || (logEpochRef?.current ?? 0) !== epoch) return void toast.info("The log was changed, so Undo is no longer available");
        let keptNewer = false;
        setState((current) => {
          const next = undoReplacedBodyweight(current, saved, before);
          keptNewer = next === null;
          return next ?? current;
        });
        queueMicrotask(() => { if (keptNewer) toast.info("Your weigh-ins changed since, so nothing was undone"); });
      } } });
      return;
    }
    toast.success(editingId ? `Bodyweight updated for ${formatDate(date)}` : `Bodyweight logged for ${formatDate(date)}`);
  };

  const deleteBodyweight = (entry: BodyweightEntry) => {
    const wasDemo = demoActiveRef.current;
    const epoch = logEpochRef?.current ?? 0;
    setState((current) => ({
      ...current,
      bodyweightEntries: current.bodyweightEntries.filter((item) => item.id !== entry.id),
      deletedBodyweightIds: [...new Set([...(current.deletedBodyweightIds ?? []), entry.id])],
    }));
    const toastId = toast("Bodyweight entry removed", {
      duration: UNDO_MS, action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          if (demoActiveRef.current !== wasDemo) {
            toast.info("Demo session changed — Undo is no longer available");
            return;
          }
          if ((logEpochRef?.current ?? 0) !== epoch) {
            toast.info("Log was reset or replaced — Undo is no longer available");
            return;
          }
          let keptNewer = false;
          setState((current) => {
            const result = restoreDeletedBodyweight(current.bodyweightEntries, entry);
            keptNewer = !result.restored;
            if (!result.restored) return current;
            const nextDeletedIds = (current.deletedBodyweightIds ?? []).filter((id) => id !== entry.id);
            return {
              ...current,
              bodyweightEntries: result.entries,
              ...(nextDeletedIds.length ? { deletedBodyweightIds: nextDeletedIds } : { deletedBodyweightIds: undefined }),
            };
          });
          queueMicrotask(() => {
            if (keptNewer) {
              toast.info(`Kept the newer bodyweight entry for ${formatDate(entry.date)}`);
            }
          });
        },
      },
    });
  };

  const updateSettings = (update: (settings: TrainingState["settings"]) => TrainingState["settings"]) =>
    setState(current => ({ ...current, settings: update(current.settings), settingsUpdatedAt: new Date().toISOString() }));
  /** Only the line goes. Weigh-ins, waist and results are never touched. */
  const removeStartLine = () => {
    const wasDemo = demoActiveRef.current, epoch = logEpochRef?.current ?? 0;
    const change: { removed?: TrainingState["settings"]["startLine"] } = {};
    updateSettings(({ startLine, ...rest }) => { change.removed = startLine; return rest; });
    const toastId = toast("Start line removed", { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      if (demoActiveRef.current !== wasDemo || (logEpochRef?.current ?? 0) !== epoch) return void toast.info("The log was changed, so Undo is no longer available");
      const { removed } = change;
      // A line set since then is newer and stays.
      if (removed) updateSettings((settings) => settings.startLine ? settings : { ...settings, startLine: removed });
    } } });
  };
  const changeActivityType = (workoutId: string, activityId: string, type: CardioEntry["activityType"]) => {
    const now = new Date().toISOString();
    setState(current => ({ ...current, workouts: current.workouts.map(workout => workout.id === workoutId && workout.status === "completed"
      ? {
          ...workout,
          updatedAt: now,
          cardio: workout.cardio.map(activity => activity.id === activityId
            ? { ...sanitizeActivityForTypeChange(activity, type, now), name: activity.name }
            : activity),
        }
      : workout) }));
  };
  /** Removal is a save with deletedAt, so a merge cannot bring the entry back. */
  const saveTrainingContext = (entry: TrainingContextEntry) =>
    setState((current) => ({ ...current, trainingContext: [...(current.trainingContext ?? []).filter((item) => item.id !== entry.id), entry] }));
  const saveStreakBreaks = (entries: StreakBreak[]) => {
    const ids = new Set(entries.map((entry) => entry.id));
    setState((current) => ({ ...current, streakBreaks: [...(current.streakBreaks ?? []).filter((item) => !ids.has(item.id)), ...entries] }));
  };
  const saveWaist = (entry: WaistEntry, replaceId?: string) =>
    setState(current => ({
      ...current,
      waistEntries: withWaistEntry(current.waistEntries ?? [], entry, replaceId),
    }));
  const updateLoadIncrement = (key: string, value: number) =>
    setState(current => ({ ...current, loadIncrements: { ...current.loadIncrements, [key]: { value, updatedAt: new Date().toISOString() } } }));
  const saveMuscleMapping = (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => {
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      exerciseMuscleOverrides: {
        ...current.exerciseMuscleOverrides,
        [coverageExerciseKey(name)]: target
          ? { primary: target.primary, secondary: target.secondary.filter((muscle) => !target.primary.includes(muscle)), updatedAt: now }
          : { primary: [], updatedAt: now, deletedAt: now },
      },
    }));
    toast.success(target ? `Mapped ${name}` : `Reset mapping for ${name}`);
  };
  const saveCustomExercise = (entry: CustomExerciseEntry) => {
    setState((current) => {
      const existing = current.customExercises ?? [];
      const idx = existing.findIndex((item) => item.id === entry.id);
      const next = idx >= 0
        ? existing.map((item, i) => (i === idx ? entry : item))
        : [entry, ...existing];
      return { ...current, customExercises: next };
    });
  };
  return { logBodyweight, deleteBodyweight, updateSettings, removeStartLine, changeActivityType, saveWaist, saveTrainingContext, saveStreakBreaks, updateLoadIncrement, saveMuscleMapping, saveCustomExercise };
}
