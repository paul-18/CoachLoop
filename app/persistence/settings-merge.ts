import type { AppSettings, TrainingState } from "../domain/training-types";

type Stamped = Pick<TrainingState, "settings" | "settingsUpdatedAt" | "settingsChangedAt">;
/** The time of everything changed before the separate times existed. */
const REST = "*";
/** Merged in their own way: these are lists of dated entries, or say something about this device only. */
const APART = new Set(["gyms", "deletedGyms", "streakGoals", "lastBackupAt"]);
/** Choices that only make sense together move together. */
const TOGETHER = [["quickLogActivities", "hiddenActivities"], ["activeGymId", "coachCheckIn"]];

/** Names every object already has. In a damaged backup they must not be taken for a setting. */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ownStamp = (side: Stamped, key: string) => side.settingsChangedAt && Object.hasOwn(side.settingsChangedAt, key) ? side.settingsChangedAt[key] : undefined;

const record = (settings: AppSettings) => settings as unknown as Record<string, unknown>;

/** Remembers when each setting was changed, so a merge never has to choose between two whole pages of settings. */
export function stampSettings(before: Stamped, after: Stamped): Record<string, string> {
  const stamps: Record<string, string> = { ...(before.settingsChangedAt ?? { [REST]: before.settingsUpdatedAt }) };
  const old = record(before.settings), next = record(after.settings);
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    if (!UNSAFE_KEYS.has(key) && !APART.has(key) && JSON.stringify(old[key]) !== JSON.stringify(next[key])) stamps[key] = after.settingsUpdatedAt;
  }
  return stamps;
}

/** The later change wins for each setting. Two copies without separate times are compared as a whole, as before. */
export function mergeSettings(newest: Stamped, older: Stamped, time: (value?: string) => number): { settings: AppSettings; settingsChangedAt?: Record<string, string> } {
  if (!newest.settingsChangedAt && !older.settingsChangedAt) return { settings: newest.settings };
  const at = (side: Stamped, key: string) => ownStamp(side, key) ?? ownStamp(side, REST) ?? side.settingsUpdatedAt;
  const later = (side: Stamped, keys: string[]) => keys.map((key) => at(side, key)).reduce((a, b) => time(b) > time(a) ? b : a);
  const a = record(newest.settings), b = record(older.settings);
  const settings: Record<string, unknown> = Object.fromEntries(Object.entries(a).filter(([key]) => !UNSAFE_KEYS.has(key)));
  const stamps: Record<string, string> = { [REST]: time(at(newest, REST)) <= time(at(older, REST)) ? at(newest, REST) : at(older, REST) };
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (UNSAFE_KEYS.has(key) || APART.has(key)) continue;
    const keys = TOGETHER.find((group) => group.includes(key)) ?? [key];
    const own = later(newest, keys), other = later(older, keys);
    if (time(other) > time(own)) {
      if (b[key] === undefined) delete settings[key]; else settings[key] = b[key];
      stamps[key] = other;
    } else stamps[key] = own;
  }
  return { settings: settings as unknown as AppSettings, settingsChangedAt: stamps };
}
