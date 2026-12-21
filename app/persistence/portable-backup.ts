import type { TrainingState } from "../domain/training-types";
import { readEntity } from "./field-conflicts";

/** Export what the athlete can see, including unresolved edits kept only on this device. */
export function portableBackup(canonical: TrainingState, displayed: TrainingState): TrainingState {
  const backup = structuredClone(displayed);
  const newerThan = (original: unknown) => {
    const time = typeof original === "string" ? Date.parse(original) : 0;
    const now = Date.now();
    const bounded = Number.isFinite(time) ? Math.min(time + 1, now + 86_400_000) : 0;
    return new Date(Math.max(now, bounded)).toISOString();
  };
  for (const conflict of canonical.pendingConflicts ?? []) {
    const path = conflict.fieldPath;
    const rawParts = path.split("/").filter(Boolean);
    const parts = rawParts.map((part) => {
      try { return decodeURIComponent(part); } catch { return part; }
    });
    if (parts[0] === "workouts" && rawParts[1]) {
      const workout = readEntity(backup, `/workouts/${rawParts[1]}`);
      if (workout) workout.updatedAt = newerThan(readEntity(canonical, `/workouts/${rawParts[1]}`)?.updatedAt);
      if (rawParts[2] && rawParts[3]) {
        const block = readEntity(backup, `/workouts/${rawParts[1]}/${rawParts[2]}/${rawParts[3]}`);
        if (block) block.updatedAt = newerThan(readEntity(canonical, `/workouts/${rawParts[1]}/${rawParts[2]}/${rawParts[3]}`)?.updatedAt);
      }
      if (rawParts[4] && rawParts[5]) {
        const child = readEntity(backup, `/workouts/${rawParts[1]}/${rawParts[2]}/${rawParts[3]}/${rawParts[4]}/${rawParts[5]}`);
        if (child) child.updatedAt = newerThan(readEntity(canonical, `/workouts/${rawParts[1]}/${rawParts[2]}/${rawParts[3]}/${rawParts[4]}/${rawParts[5]}`)?.updatedAt);
      }
    } else if (parts[0] === "settings") backup.settingsUpdatedAt = newerThan(canonical.settingsUpdatedAt);
    else if (parts[0] === "goals") backup.goalsUpdatedAt = newerThan(canonical.goalsUpdatedAt);
    else if (parts[0] === "coachProfile") backup.coachProfileUpdatedAt = newerThan(canonical.coachProfileUpdatedAt);
    else if (parts[0] === "bodyweightEntries" && parts[1]) {
      const target = backup.bodyweightEntries.find((entry) => entry.id === parts[1] || entry.date === parts[1]);
      const baseEntry = canonical.bodyweightEntries.find((entry) => entry.id === parts[1] || entry.date === parts[1]);
      if (target) target.updatedAt = newerThan(baseEntry?.updatedAt);
    } else if (parts[0] === "waistEntries" && parts[1] && backup.waistEntries) {
      const target = backup.waistEntries.find((entry) => entry.id === parts[1] || entry.date === parts[1]);
      const baseEntry = canonical.waistEntries?.find((entry) => entry.id === parts[1] || entry.date === parts[1]);
      if (target) target.updatedAt = newerThan(baseEntry?.updatedAt);
    } else if (parts[0] === "benchmarks" && parts[1] && backup.benchmarks) {
      const target = backup.benchmarks.find((entry) => entry.id === parts[1]);
      const baseEntry = canonical.benchmarks?.find((entry) => entry.id === parts[1]);
      if (target) target.updatedAt = newerThan(baseEntry?.updatedAt);
    } else if (parts[0] === "scheduleContext" && parts[1] && parts[2]) {
      const list = parts[1] === "events" ? backup.scheduleContext.events : parts[1] === "phases" ? backup.scheduleContext.phases : null;
      const baseList = parts[1] === "events" ? canonical.scheduleContext.events : parts[1] === "phases" ? canonical.scheduleContext.phases : null;
      const target = list?.find((entry) => entry.id === parts[2]);
      const baseEntry = baseList?.find((entry) => entry.id === parts[2]);
      if (target) target.updatedAt = newerThan(baseEntry?.updatedAt);
    } else if (parts[0] === "loadIncrements" && parts[1] && backup.loadIncrements?.[parts[1]]) {
      backup.loadIncrements[parts[1]].updatedAt = newerThan(canonical.loadIncrements?.[parts[1]]?.updatedAt);
    } else if (parts[0] === "exerciseAliases") {
      backup.exerciseAliasesUpdatedAt = newerThan(canonical.exerciseAliasesUpdatedAt);
    } else if (parts[0] === "exerciseMuscleOverrides" && parts[1] && backup.exerciseMuscleOverrides[parts[1]]) {
      backup.exerciseMuscleOverrides[parts[1]].updatedAt = newerThan(canonical.exerciseMuscleOverrides[parts[1]]?.updatedAt);
    }
  }
  const sameAsCanonical = JSON.stringify(canonical) === JSON.stringify(displayed);
  if (!sameAsCanonical) {
    backup.resolvedConflictIds = [...new Set([...(backup.resolvedConflictIds ?? []), ...(backup.pendingConflicts ?? []).map((item) => item.id)])];
    backup.pendingConflicts = [];
  }
  return backup;
}
