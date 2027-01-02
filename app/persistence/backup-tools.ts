import { ZodError } from "zod";
import { type TrainingState, type WorkoutSession } from "../domain/training-types";
import { mergeRestoredState } from "./cloud-sync";
import { validateSyncedState } from "./training-validation";
import { prepareLoadedState } from "./migrations";
import { APP_RELEASE } from "../app-release";
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
export const LARGE_BACKUP_BYTES = 10 * 1024 * 1024;
const checkBackupSize = (text: string) => {
  if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error("Backup is too large (maximum 50 MB). Keep your log; do not reset or clear storage. A split-backup export is needed for logs this large.");
};
/** The same size boundary applies on export and restore: never label an unusable file a full backup. */
export function serializeBackup(state: TrainingState): string {
  const text = JSON.stringify({ ...validateSyncedState(state), writtenByRelease: APP_RELEASE }, null, 2);
  checkBackupSize(text);
  return text;
}
export function parseBackup(text: string): TrainingState { return parseBackupReview(text).state; }

class WorkerStartupError extends Error {}

/** Parse a large backup in a worker so the page stays responsive. Falls back to the main thread when workers cannot start. */
export async function parseBackupReviewLarge(file: File, options?: { signal?: AbortSignal }): Promise<ReturnType<typeof parseBackupReview>> {
  if (file.size > MAX_BACKUP_BYTES) {
    throw new Error("Backup is too large (maximum 50 MB). Keep your log; do not reset or clear storage. A split-backup export is needed for logs this large.");
  }
  try {
    return await parseBackupReviewInWorker(file, options?.signal);
  } catch (error) {
    if (error instanceof WorkerStartupError && !options?.signal?.aborted) return parseBackupReview(await file.text());
    throw error;
  }
}

function parseBackupReviewInWorker(file: File, signal?: AbortSignal): Promise<ReturnType<typeof parseBackupReview>> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_BACKUP_BYTES) {
      reject(new Error("Backup is too large (maximum 50 MB). Keep your log; do not reset or clear storage. A split-backup export is needed for logs this large."));
      return;
    }
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL("./backup-worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      reject(new WorkerStartupError(error instanceof Error ? error.message : "Backup worker failed to start"));
      return;
    }
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<{ ok: boolean; review?: ReturnType<typeof parseBackupReview>; message?: string }>) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (event.data.ok && event.data.review) resolve(event.data.review);
      else reject(new Error(event.data.message ?? "That file is not a valid Coach Loop backup"));
    };
    worker.onmessageerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Backup worker returned an unreadable response"));
    };
    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new WorkerStartupError("Backup worker failed to start"));
    };
    file.arrayBuffer().then(
      (buffer) => {
        if (settled) return;
        try {
          worker.postMessage({ buffer }, [buffer]);
        } catch (error) {
          settled = true;
          cleanup();
          reject(new WorkerStartupError(error instanceof Error ? error.message : "Backup worker failed to start"));
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error instanceof Error ? error : new Error("Could not read the backup file"));
      },
    );
  });
}
/** A part of the wrong kind would be read as empty, and the loss would go unnoticed. A part an older backup never had is fine. */
function refuseDamagedParts(input: Record<string, unknown>) {
  const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
  const refuse = (part: string) => { throw new Error(`the ${part} cannot be read. Your current log has not changed.`); };
  const lists = { benchmarks: "list of tests", deletedWorkoutIds: "list of deleted workouts", deletedBodyweightIds: "list of deleted bodyweights" };
  for (const [key, part] of Object.entries(lists)) if (input[key] != null && !Array.isArray(input[key])) refuse(part);
  const records = { settings: "settings part", scheduleContext: "events part", exerciseMuscleOverrides: "muscle choices part", exerciseAliases: "exercise names part", loadIncrements: "weight steps part" };
  for (const [key, part] of Object.entries(records)) if (input[key] != null && !isRecord(input[key])) refuse(part);
  const schedule = input.scheduleContext;
  if (isRecord(schedule)) for (const key of ["events", "phases"]) if (schedule[key] != null && !Array.isArray(schedule[key])) refuse("events part");
}

/** Returns migration disclosures without writing or mutating the selected file. */
export function parseBackupReview(text: string, options?: { skipSizeCheck?: boolean }): { state: TrainingState; notices: string[]; writtenByRelease: string | null; newerReleaseWarning: string | null } {
  if (!options?.skipSizeCheck) checkBackupSize(text);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("This JSON file is incomplete or corrupt"); }
  if (!raw || typeof raw !== "object" || !("version" in raw)) throw new Error("Choose a Coach Loop JSON backup");
  const obj = raw as { version?: unknown; evidenceVersion?: unknown; writtenByRelease?: unknown };
  if ("format" in raw && raw.format === "coach-loop-recovery") throw new Error("Choose an individual checkpoint JSON, not the diagnostic recovery bundle");
  if (obj.version !== 1 || (obj.evidenceVersion !== undefined && obj.evidenceVersion !== 1 && obj.evidenceVersion !== 2)) throw new Error("This backup requires a different or newer Coach Loop version");
  try {
    const stateInput = { ...(raw as Record<string, unknown>) };
    delete stateInput.writtenByRelease;
    refuseDamagedParts(stateInput);
    const state = prepareLoadedState(stateInput);
    const notices: string[] = [];
    if (obj.evidenceVersion !== 2) {
      notices.push("Older backup: supported legacy fields and training evidence were migrated. Review the preview before restoring.");
      const original = raw as { bodyweightEntries?: { updatedAt?: unknown }[]; waistEntries?: { updatedAt?: unknown }[] };
      const count = [...(original.bodyweightEntries ?? []), ...(original.waistEntries ?? [])].filter(entry => entry.updatedAt === undefined).length;
      if (count) notices.push(`${count} legacy measurement timestamp(s) were missing. Their measurement dates at midnight UTC are used, rather than today's date. Merge can retain newer local measurements; Complete restore uses this backup.`);
    }
    const writtenByRelease = typeof obj.writtenByRelease === "string" ? obj.writtenByRelease : null;
    const writtenTuple = parseReleaseTuple(writtenByRelease);
    const currentTuple = parseReleaseTuple(APP_RELEASE);
    const newerReleaseWarning = writtenTuple && currentTuple && compareReleaseTuples(writtenTuple, currentTuple) > 0
      ? `This backup was written by Coach Loop ${writtenByRelease}, newer than this release (${APP_RELEASE}). Some newer details may not appear here.`
      : null;
    return { state, notices, writtenByRelease, newerReleaseWarning };
  } catch (error) {
    // Zod's own message is a block of JSON; name the damaged record instead.
    const issue = error instanceof ZodError ? error.issues[0] : null;
    const detail = issue ? `a damaged record at ${issue.path.map((part) => typeof part === "number" ? `#${part + 1}` : String(part)).join(" > ") || "the top level"} (${issue.message.slice(0, 120)}). Your current log has not changed.` : error instanceof Error ? error.message.slice(0, 220) : "check its records";
    throw new Error(`Backup contains invalid data: ${detail}`);
  }
}
function parseReleaseTuple(value: string | null): number[] | null {
  const match = value?.trim().match(/^v(\d+(?:\.\d+)*)$/i);
  if (!match) return null;
  const parts = match[1].split(".").map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}
function compareReleaseTuples(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
/** The same name every time, so bringing the same thing back twice gives one copy. Deleted again since, it gets the next name. */
const recoveredId = (id: string, gone: ReadonlySet<string>) => {
  const source = id.replace(/^recovered-\d+-/, "").slice(0, 480);
  let count = 1;
  while (gone.has(`recovered-${count}-${source}`)) count += 1;
  return `recovered-${count}-${source}`;
};
/** Deliberate recovery uses new IDs so existing tombstones still protect stale merges. */
export function recoverDeleted(current: TrainingState, backup: TrainingState): TrainingState {
  const copy = structuredClone(backup);
  const workoutIdMap = new Map<string, string>();
  const goneWorkouts = new Set(current.deletedWorkoutIds);
  for (const workout of copy.workouts) {
    const local = current.workouts.find(w => w.id === workout.id);
    if (current.deletedWorkoutIds.includes(workout.id)) {
      const nextId = recoveredId(workout.id, goneWorkouts);
      workoutIdMap.set(workout.id, nextId);
      workout.id = nextId;
      delete workout.originKey;
    }
    if (local) {
      const replace = (id: string, deleted: string[] = []) => deleted.includes(id) ? recoveredId(id, new Set(deleted)) : id;
      const exerciseIdMap = new Map<string, string>();
      workout.exercises.forEach(e => {
        const old = e.id; e.id = replace(old, local.deletedExerciseIds);
        if (e.id !== old) exerciseIdMap.set(old, e.id);
        const localExercise = local.exercises.find(x => x.id === old);
        e.sets.forEach(s => { s.id = replace(s.id, localExercise?.deletedSetIds); });
        workout.blockOrder.forEach(b => { if (b.id === old) b.id = e.id; });
      });
      workout.exercises.forEach(e => {
        if (e.substitutedForId && exerciseIdMap.has(e.substitutedForId)) {
          e.substitutedForId = exerciseIdMap.get(e.substitutedForId);
        }
      });
      workout.cardio.forEach(c => {
        const old = c.id; c.id = replace(old, local.deletedActivityIds);
        workout.blockOrder.forEach(b => { if (b.id === old) b.id = c.id; });
        const localCardio = local.cardio.find(x => x.id === old);
        if (localCardio) {
          c.segments?.forEach(seg => { seg.id = replace(seg.id, localCardio.deletedSegmentIds); });
          c.efforts?.forEach(eff => { eff.id = replace(eff.id, localCardio.deletedEffortIds); });
          c.mobilityMoves?.forEach(mv => { mv.id = replace(mv.id, localCardio.deletedMobilityMoveIds); });
        }
      });
    }
  }
  for (const workout of copy.workouts) {
    if (workout.templateId && workoutIdMap.has(workout.templateId)) {
      workout.templateId = workoutIdMap.get(workout.templateId);
    }
  }
  if (copy.settings.splitRotation) {
    copy.settings.splitRotation.templateIds = copy.settings.splitRotation.templateIds.map((id) => workoutIdMap.get(id) ?? id);
    if (copy.settings.splitRotation.lastCompletedTemplateId && workoutIdMap.has(copy.settings.splitRotation.lastCompletedTemplateId)) {
      copy.settings.splitRotation.lastCompletedTemplateId = workoutIdMap.get(copy.settings.splitRotation.lastCompletedTemplateId) ?? null;
    }
  }
  const now = new Date().toISOString();
  /** Brought back before: the copy that is there now stays as it is, with anything changed since. */
  const bringBack = <T extends { id: string }>(entry: T, here: readonly T[] | undefined, gone: ReadonlySet<string>): T => {
    const id = recoveredId(entry.id, gone);
    return here?.find((item) => item.id === id) ?? { ...entry, id, updatedAt: now };
  };
  const goneGyms = new Set((current.settings.deletedGyms ?? []).map((gym) => gym.id));
  if (copy.settings.gyms?.some((gym) => goneGyms.has(gym.id))) copy.settings.gyms = copy.settings.gyms.map((gym) => goneGyms.has(gym.id) ? { ...gym, updatedAt: now } : gym);
  if (copy.bodyweightEntries && current.deletedBodyweightIds?.length) {
    const deletedBw = new Set(current.deletedBodyweightIds);
    // A day that has a weight now was put right on purpose: the wrong one must not come back over it.
    const kept = new Set(current.bodyweightEntries.map(bw => bw.date));
    copy.bodyweightEntries = copy.bodyweightEntries.filter(bw => !deletedBw.has(bw.id) || !kept.has(bw.date)).map(bw =>
      deletedBw.has(bw.id) ? { ...bw, id: recoveredId(bw.id, deletedBw), updatedAt: now } : bw,
    );
  }
  if (copy.benchmarks && current.benchmarks) {
    const localDeleted = new Set(current.benchmarks.filter(b => b.deletedAt).map(b => b.id));
    copy.benchmarks = copy.benchmarks.map(b => {
      const localBenchmark = current.benchmarks?.find(entry => entry.id === b.id);
      const localDeletedAttempts = new Set(localBenchmark?.deletedAttemptIds ?? []);
      const attempts = localDeletedAttempts.size > 0 && b.attempts
        ? b.attempts.map(attempt => localDeletedAttempts.has(attempt.id) ? bringBack(attempt, localBenchmark?.attempts, localDeletedAttempts) : attempt)
        : b.attempts;
      const deletedAttemptIds = b.deletedAttemptIds?.filter(id => !localDeletedAttempts.has(id));
      const next = {
        ...b,
        ...(attempts ? { attempts } : {}),
        ...(deletedAttemptIds?.length ? { deletedAttemptIds } : { deletedAttemptIds: undefined }),
      };
      return (!next.deletedAt && localDeleted.has(next.id))
        ? bringBack(next, current.benchmarks, localDeleted)
        : next;
    });
  }
  if (copy.trainingContext && current.trainingContext) {
    const localDeleted = new Set(current.trainingContext.filter(e => e.deletedAt).map(e => e.id));
    copy.trainingContext = copy.trainingContext.map(e => (!e.deletedAt && localDeleted.has(e.id)) ? bringBack(e, current.trainingContext, localDeleted) : e);
  }
  if (copy.streakBreaks && current.streakBreaks) {
    const localDeleted = new Set(current.streakBreaks.filter(e => e.deletedAt).map(e => e.id));
    copy.streakBreaks = copy.streakBreaks.map(e => (!e.deletedAt && localDeleted.has(e.id)) ? bringBack(e, current.streakBreaks, localDeleted) : e);
  }
  if (copy.customExercises && current.customExercises) {
    const localDeleted = new Set(current.customExercises.filter(e => e.deletedAt).map(e => e.id));
    copy.customExercises = copy.customExercises.map(e => (!e.deletedAt && localDeleted.has(e.id)) ? bringBack(e, current.customExercises, localDeleted) : e);
  }
  if (copy.waistEntries && current.waistEntries) {
    const localDeleted = new Set(current.waistEntries.filter(w => w.deletedAt).map(w => w.id));
    const kept = new Set(current.waistEntries.filter(w => !w.deletedAt).map(w => w.date));
    copy.waistEntries = copy.waistEntries.filter(w => w.deletedAt || !localDeleted.has(w.id) || !kept.has(w.date)).map(w => (!w.deletedAt && localDeleted.has(w.id)) ? bringBack(w, current.waistEntries, localDeleted) : w);
  }
  if (copy.scheduleContext?.events && current.scheduleContext?.events) {
    const localDeleted = new Set(current.scheduleContext.events.filter(e => e.deletedAt).map(e => e.id));
    copy.scheduleContext.events = copy.scheduleContext.events.map(e => (!e.deletedAt && localDeleted.has(e.id)) ? bringBack(e, current.scheduleContext.events, localDeleted) : e);
  }
  if (copy.scheduleContext?.phases && current.scheduleContext?.phases) {
    const localDeleted = new Set(current.scheduleContext.phases.filter(p => p.deletedAt).map(p => p.id));
    copy.scheduleContext.phases = copy.scheduleContext.phases.map(p => (!p.deletedAt && localDeleted.has(p.id)) ? bringBack(p, current.scheduleContext.phases, localDeleted) : p);
  }
  for (const [key, override] of Object.entries(copy.exerciseMuscleOverrides ?? {})) {
    if (!override.deletedAt && current.exerciseMuscleOverrides?.[key]?.deletedAt) {
      copy.exerciseMuscleOverrides[key] = { ...override, updatedAt: now };
    }
  }
  copy.activeWorkoutId = null;
  return copy;
}
const cleanDeleted = (w: WorkoutSession): WorkoutSession => ({
  ...w,
  deletedExerciseIds: w.deletedExerciseIds?.length ? w.deletedExerciseIds : undefined,
  deletedActivityIds: w.deletedActivityIds?.length ? w.deletedActivityIds : undefined,
  exercises: w.exercises.map(e => ({
    ...e,
    deletedSetIds: e.deletedSetIds?.length ? e.deletedSetIds : undefined,
  })),
});

/** The order the fields happen to be stored in means nothing, and neither does an empty one. */
const inOrder = (value: unknown): unknown => Array.isArray(value) ? value.map(inOrder)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => [key, inOrder(item)])) : value;

/** A list that was never used and an empty one are the same to the athlete. */
const sectionText = (value: unknown, anyOrder = false) => {
  const text = JSON.stringify(inOrder(anyOrder && Array.isArray(value) ? [...value as { id: string }[]].sort((a, b) => a.id.localeCompare(b.id)) : value)) ?? "";
  return text === "[]" || text === "{}" ? "" : text;
};

export function backupChanges(current: TrainingState, merged: TrainingState) {
  // Merging also tidies old entries. Put through the same tidying, this log shows only what the backup really changes.
  const tidy = mergeRestoredState(current, current);
  const currentById = new Map(tidy.workouts.map(w => [w.id, w]));
  return {
    changed: merged.workouts.filter(w => { const prior = currentById.get(w.id); return prior && JSON.stringify(inOrder(cleanDeleted(prior))) !== JSON.stringify(inOrder(cleanDeleted(w))); }).length,
    sections: (["settings", "goals", "coachProfile", "bodyweightEntries", "waistEntries", "benchmarks", "exerciseAliases", "exerciseMuscleOverrides", "loadIncrements", "scheduleContext", "trainingContext", "streakBreaks", "customExercises"] as const).filter(key => {
      // Merging may put measurements in another order, which changes nothing.
      const anyOrder = key === "bodyweightEntries" || key === "waistEntries" || key === "benchmarks" || key === "customExercises" || key === "trainingContext" || key === "streakBreaks";
      return sectionText(tidy[key], anyOrder) !== sectionText(merged[key], anyOrder);
    }),
  };
}

export type RestoreMode = "merge" | "replace";
/** Replacement preserves the backup itself; merging retains newer local revisions. */
export function restoredState(current: TrainingState, backup: TrainingState, mode: RestoreMode = "merge", recover = false): TrainingState {
  const checked = validateSyncedState(backup);
  if (mode === "replace") return structuredClone(checked);
  try {
    return validateSyncedState(mergeRestoredState(current, recover ? recoverDeleted(current, checked) : checked));
  } catch (error) {
    const issue = error instanceof ZodError ? error.issues[0] : null;
    if (!issue) throw error;
    const place = issue.path.length ? String(issue.path[0]).replace(/([A-Z])/g, " $1").toLowerCase() : "the log";
    throw new Error(issue.code === "too_big"
      ? `Together the two logs hold more ${place} than one log can store${"maximum" in issue ? ` (${Number(issue.maximum).toLocaleString()})` : ""}. Nothing was changed. Choose Complete restore, or keep this log.`
      : `The merged log would not be valid at ${place}. Nothing was changed.`, { cause: error });
  }
}
