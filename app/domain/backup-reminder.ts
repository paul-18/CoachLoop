import { localDate, type TrainingState, type WorkoutSession } from "./training-types";

export const BACKUP_REMINDER_DAYS = 14;
export const BACKUP_SNOOZE_DAYS = 7;

const DAY_MS = 86_400_000;

export function isoToLocalDay(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) return localDate(new Date(parsed));
  return trimmed.slice(0, 10);
}

function workoutTimestampMs(timestamp: string | null | undefined): number {
  if (!timestamp) return 0;
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function workoutLatestBackupTimestampMs(
  workout: Pick<WorkoutSession, "updatedAt" | "completedAt" | "createdAt">,
): number {
  return Math.max(
    workoutTimestampMs(workout.updatedAt),
    workoutTimestampMs(workout.completedAt),
    workoutTimestampMs(workout.createdAt),
  );
}

export function sessionsChangedSinceBackup(state: TrainingState): number {
  const lastBackupAt = state.settings.lastBackupAt;
  const lastBackupMs = workoutTimestampMs(lastBackupAt);
  return state.workouts.filter((workout) => {
    if (workout.status !== "completed") return false;
    if (!lastBackupAt) return true;
    return workoutLatestBackupTimestampMs(workout) > lastBackupMs;
  }).length;
}

export type BackupReminderInfo = {
  daysSinceBackup: number | null;
  daysSinceActivity: number;
  sessionsSinceBackup: number;
};

export function backupReminderState(state: TrainingState, today: string): BackupReminderInfo | null {
  const completed = state.workouts.filter((workout) => workout.status === "completed");
  if (!completed.length) return null;

  const lastBackupAt = state.settings.lastBackupAt;
  const sessionsSinceBackup = sessionsChangedSinceBackup(state);
  if (sessionsSinceBackup === 0) return null;

  const todayMs = Date.parse(`${today}T12:00:00Z`);
  if (!Number.isFinite(todayMs)) return null;

  if (lastBackupAt) {
    const backupDay = isoToLocalDay(lastBackupAt);
    const backupDayMs = Date.parse(`${backupDay}T12:00:00Z`);
    if (!Number.isFinite(backupDayMs)) return null;
    const daysSinceBackup = Math.floor((todayMs - backupDayMs) / DAY_MS);
    if (daysSinceBackup < BACKUP_REMINDER_DAYS) return null;
    return { daysSinceBackup, daysSinceActivity: daysSinceBackup, sessionsSinceBackup };
  }

  let earliestDate = completed[0]!.date;
  for (const workout of completed) {
    if (workout.date < earliestDate) earliestDate = workout.date;
  }
  const earliestMs = Date.parse(`${earliestDate}T12:00:00Z`);
  if (!Number.isFinite(earliestMs)) return null;
  const daysSinceActivity = Math.floor((todayMs - earliestMs) / DAY_MS);
  if (daysSinceActivity < BACKUP_REMINDER_DAYS) return null;
  return { daysSinceBackup: null, daysSinceActivity, sessionsSinceBackup };
}

export function isBackupNudgeSnoozed(snoozedUntil: string | null, today: string): boolean {
  return Boolean(snoozedUntil && snoozedUntil > today);
}

export function nextBackupSnoozeDate(today: string): string {
  const baseMs = Date.parse(`${today}T12:00:00Z`);
  if (!Number.isFinite(baseMs)) return today;
  const next = new Date(baseMs + BACKUP_SNOOZE_DAYS * DAY_MS);
  const year = next.getUTCFullYear();
  const month = String(next.getUTCMonth() + 1).padStart(2, "0");
  const day = String(next.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Nothing here that a restore could overwrite, so there is nothing to ask about. */
export function isEmptyLog(state: TrainingState): boolean {
  const kept = (items: readonly { deletedAt?: string }[] | undefined) => (items ?? []).some((item) => !item.deletedAt);
  return !state.workouts.length && !state.bodyweightEntries.length && !kept(state.waistEntries) && !kept(state.benchmarks)
    && !kept(state.customExercises) && !kept(state.trainingContext) && !kept(state.streakBreaks) && !kept(state.scheduleContext.events) && !kept(state.scheduleContext.phases)
    && !state.goals.some((goal) => goal.trim()) && !state.coachProfile.trim();
}
