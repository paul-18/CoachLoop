import type { AppSettings, SavedGym } from "./training-types";

/** Things a gym may have, in small groups. Free text covers the rest. */
export const GYM_GROUPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["Weights", ["Barbell", "Dumbbells", "Kettlebells", "EZ bar", "Trap bar"]],
  ["Stations", ["Rack", "Bench", "Cables", "Machines", "Smith machine", "Pull-up bar", "Dip bars"]],
  ["Cardio", ["Treadmill", "Bike", "Rower", "SkiErg", "Stair climber", "Elliptical", "Pool"]],
  ["Extras", ["Bands", "Rings or TRX", "Jump box", "Medicine ball", "Jump rope", "Sled", "Weight vest"]],
];
export const GYM_EQUIPMENT = GYM_GROUPS.flatMap(([, items]) => items);

/** What the summary for the AI says about where you train. */
export const gymText = (gym: SavedGym) => {
  const equipment = gym.equipment.trim(), notes = (gym.notes ?? "").replace(/\s+/g, " ").trim();
  return `${gym.name}${equipment ? `: ${equipment}` : ""}${notes ? `. Notes: ${notes}` : ""}`;
};

/** The gym in use. Once other equipment is typed, no gym is in use any more. */
export const activeGym = (settings: Pick<AppSettings, "gyms" | "activeGymId" | "coachCheckIn">): SavedGym | null =>
  settings.gyms?.find((gym) => gym.id === settings.activeGymId && (settings.coachCheckIn.equipment ?? "") === gymText(gym)) ?? null;

export const equipmentList = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean);
/** The same list with each thing once, whatever its capitals. */
export const uniqueEquipment = (text: string) => { const seen = new Set<string>(); return equipmentList(text).filter((item) => { const key = item.toLowerCase(); return seen.has(key) ? false : Boolean(seen.add(key)); }).join(", "); };
export function toggleEquipment(text: string, item: string): string {
  const list = equipmentList(text);
  const has = list.some((entry) => entry.toLowerCase() === item.toLowerCase());
  return (has ? list.filter((entry) => entry.toLowerCase() !== item.toLowerCase()) : [...list, item]).join(", ");
}

/** A time more than a day ahead comes from a wrong clock, so any real change outranks it. */
const time = (value: string | undefined) => { const ms = Date.parse(value ?? ""); return !Number.isFinite(ms) ? 0 : ms > Date.now() + 86_400_000 ? 1 : ms; };
export const MAX_GYMS = 50;
const MAX_DELETED = 200;
type GymSettings = Pick<AppSettings, "gyms" | "deletedGyms">;

export const saveGym = <T extends GymSettings>(settings: T, gym: SavedGym, at = new Date().toISOString(), index = Infinity): T => {
  const list = settings.gyms ?? [], next = { ...gym, updatedAt: at };
  return {
    ...settings,
    gyms: list.some((item) => item.id === gym.id) ? list.map((item) => item.id === gym.id ? next : item) : [...list.slice(0, index), next, ...list.slice(index)],
    ...(settings.deletedGyms ? { deletedGyms: settings.deletedGyms.filter((item) => item.id !== gym.id) } : {}),
  };
};
export const removeGym = <T extends GymSettings>(settings: T, id: string, at = new Date().toISOString()): T => ({
  ...settings,
  gyms: (settings.gyms ?? []).filter((gym) => gym.id !== id),
  deletedGyms: [...(settings.deletedGyms ?? []).filter((item) => item.id !== id), { id, at }].slice(-MAX_DELETED),
});

/** After joining two copies: when the picked gym changed on the other one, its new contents are used too. */
export function refreshActiveGym(settings: AppSettings, sides: AppSettings[]): AppSettings {
  const gym = settings.gyms?.find((item) => item.id === settings.activeGymId), text = settings.coachCheckIn.equipment ?? "";
  if (!gym || text === gymText(gym) || !sides.some((side) => side.gyms?.some((item) => item.id === gym.id && gymText(item) === text))) return settings;
  return { ...settings, coachCheckIn: { ...settings.coachCheckIn, equipment: gymText(gym) } };
}

/** Gyms from both copies: the later change to a gym wins, and one that was removed stays removed. */
export function mergeGyms(newest: GymSettings, older: GymSettings): GymSettings {
  const removed = new Map<string, string>();
  for (const item of [...(older.deletedGyms ?? []), ...(newest.deletedGyms ?? [])]) if (!removed.has(item.id) || time(item.at) > time(removed.get(item.id))) removed.set(item.id, item.at);
  const gyms = new Map((newest.gyms ?? []).map((gym) => [gym.id, gym]));
  const same = (gym: SavedGym) => gymText(gym).trim().toLowerCase();
  const known = new Set((newest.gyms ?? []).map(same));
  for (const gym of older.gyms ?? []) {
    const own = gyms.get(gym.id);
    if (own ? time(gym.updatedAt) > time(own.updatedAt) : !known.has(same(gym))) gyms.set(gym.id, gym);
  }
  const kept = [...gyms.values()].filter((gym) => !removed.has(gym.id) || time(gym.updatedAt) > time(removed.get(gym.id))).slice(0, MAX_GYMS);
  const gone = [...removed].filter(([id]) => !kept.some((gym) => gym.id === id)).map(([id, at]) => ({ id, at })).sort((a, b) => time(a.at) - time(b.at)).slice(-MAX_DELETED);
  return { ...(newest.gyms || kept.length ? { gyms: kept } : {}), ...(newest.deletedGyms || gone.length ? { deletedGyms: gone } : {}) };
}
