import type { AppSettings, SavedGym } from "./training-types";

/** Things a gym may have. Free text covers the rest. */
export const GYM_EQUIPMENT = ["Barbell", "Rack", "Bench", "Dumbbells", "Kettlebells", "Cables", "Machines", "Pull-up bar", "Bands", "Treadmill", "Bike", "Rower", "Sled", "Pool"] as const;


/** What the summary for the AI says about where you train. */
export const gymText = (gym: SavedGym) => gym.equipment.trim() ? `${gym.name}: ${gym.equipment.trim()}` : gym.name;

/** The gym in use. Once other equipment is typed, no gym is in use any more. */
export const activeGym = (settings: Pick<AppSettings, "gyms" | "activeGymId" | "coachCheckIn">): SavedGym | null =>
  settings.gyms?.find((gym) => gym.id === settings.activeGymId && (settings.coachCheckIn.equipment ?? "") === gymText(gym)) ?? null;

export const equipmentList = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean);
export function toggleEquipment(text: string, item: string): string {
  const list = equipmentList(text);
  const has = list.some((entry) => entry.toLowerCase() === item.toLowerCase());
  return (has ? list.filter((entry) => entry.toLowerCase() !== item.toLowerCase()) : [...list, item]).join(", ");
}
