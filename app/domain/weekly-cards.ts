import { localDate, type TrainingState, type WorkoutSession } from "./training-types";
import { dateInWindow, localDateDaysEarlier } from "./training-insights";
import { workoutLiftingVolume } from "./training-metrics";
import { activityRows, activityTotals } from "./training-workflow";
import { activityBreakdownForLastDays } from "./training-coverage";
import { hyroxTotal } from "./hyrox";
import { DEFAULT_WEEKLY_CARDS, WEEKLY_CARD_OPTIONS, type WeeklyCard } from "./display-preferences";

export function weeklyCards(state: TrainingState) {
  const breakdown = activityBreakdownForLastDays(state, state.settings.defaultUnit);
  const today = localDate();
  const windowStart = localDateDaysEarlier(6, today);
  const hasExplicitSelection = state.settings.weeklyCards !== undefined;
  const selected = state.settings.weeklyCards ?? DEFAULT_WEEKLY_CARDS;
  const hyroxWorkouts = state.workouts.filter(
    (workout): workout is WorkoutSession & { hyrox: NonNullable<WorkoutSession["hyrox"]> } =>
      workout.status === "completed" && Boolean(workout.hyrox) && dateInWindow(workout.date, 7, today),
  );
  const effectiveSelected = !hasExplicitSelection && hyroxWorkouts.length > 0 && selected.length > 0 && !selected.includes("hyrox")
    ? [...selected, "hyrox" as const]
    : selected;
  return effectiveSelected.map(id => {
    const title = WEEKLY_CARD_OPTIONS.find(option => option.id === id)!.label;
    if (id === "strength") {
      const lifts = state.workouts.filter(workout => workout.status === "completed" && dateInWindow(workout.date, 7, today)).map(workout => ({ date: workout.date, ...workoutLiftingVolume(workout, state.settings.defaultUnit) }));
      const volume = lifts.reduce((sum, lift) => sum + lift.volume, 0);
      const sets = lifts.reduce((sum, lift) => sum + lift.countedSets, 0);
      return { id, title, value: `${Math.round(volume).toLocaleString()} ${state.settings.defaultUnit} × reps`, detail: `${sets} loaded set${sets === 1 ? "" : "s"} · excludes bodyweight`, dates: [...new Set(lifts.filter(lift => lift.countedSets > 0).map(lift => lift.date))], empty: sets === 0 };
    }
    if (id === "hyrox") {
      const sessions = hyroxWorkouts.length;
      const minutes = hyroxWorkouts.reduce((sum, workout) => sum + hyroxTotal(workout.hyrox) / 60000, 0);
      const dates = [...new Set(hyroxWorkouts.map(workout => workout.date))];
      return { id, title, value: `${sessions}`, detail: `${sessions} session${sessions === 1 ? "" : "s"}${minutes > 0 ? ` · ${Math.round(minutes)} min` : ""}`, dates, empty: sessions === 0 };
    }
    const rows = activityRows(state, id, windowStart, today);
    const totals = activityTotals(rows);
    const special = id === "run" ? breakdown.runs : id === "ruck" ? breakdown.rucks : id === "water_polo" ? breakdown.waterPolo : id === "circuit" ? breakdown.circuits : null;
    const sessions = special?.sessions ?? new Set(rows.map(row => row.workout.id)).size;
    const minutes = special?.minutes ?? totals.minutes;
    const distance = special?.distanceKm ?? totals.distance;
    const dates = special?.dates ?? [...new Set(rows.map(row => row.workout.date))];
    const distanceTypes: WeeklyCard[] = ["run", "ruck", "swim", "bike", "row", "walk", "hike"];
    const flagDistance = special ? special.distanceIncomplete : totals.distanceIncomplete;
    const flagMinutes = special ? special.minutesIncomplete : totals.minutesIncomplete;
    const value = flagDistance && distanceTypes.includes(id) ? "Not fully recorded" : distanceTypes.includes(id) ? `${Number(distance.toFixed(2))} km` : id === "circuit" || id === "force" ? `${sessions}` : flagMinutes ? "Not fully recorded" : `${Math.round(minutes)} min`;
    const load = id === "ruck" && breakdown.rucks.loadDistance ? ` · ${Math.round(breakdown.rucks.loadDistance)} ${state.settings.defaultUnit}·km` : "";
    const duration = flagMinutes || (id === "circuit" && sessions > 0 && minutes === 0) ? (id === "run" ? " · running time not fully recorded" : " · time not recorded") : distanceTypes.includes(id) || id === "circuit" || id === "force" ? (minutes > 0 ? ` · ${Math.round(minutes)} min` : "") : "";
    const distText = flagDistance ? (id === "force" ? " · distance not fully recorded" : "") : (id === "force" && distance > 0) ? ` · ${Number(distance.toFixed(2))} km` : "";
    const detail = `${sessions} session${sessions === 1 ? "" : "s"}${duration}${distText}${load}`;
    return { id, title, value, detail, dates, empty: sessions === 0 };
  });
}
