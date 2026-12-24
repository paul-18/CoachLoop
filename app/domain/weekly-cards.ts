import { localDate, type TrainingState, type WorkoutSession } from "./training-types";
import { hasCompletedActivityWork } from "./completion";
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
  const selected = state.settings.weeklyCards ?? DEFAULT_WEEKLY_CARDS;
  const hyroxWorkouts = state.workouts.filter(
    (workout): workout is WorkoutSession & { hyrox: NonNullable<WorkoutSession["hyrox"]> } =>
      workout.status === "completed" && Boolean(workout.hyrox) && dateInWindow(workout.date, 7, today),
  );
  return selected.map(id => {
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
    const noRecordedDistance = distanceTypes.includes(id) && !flagDistance && distance <= 0;
    // A known distance is worth showing; the detail says some of it is missing.
    const partDistance = flagDistance && distanceTypes.includes(id) && distance > 0;
    const value = flagDistance && distanceTypes.includes(id) && !partDistance
      ? "Not fully recorded"
      : distanceTypes.includes(id)
        ? (distance > 0 ? `${Number(distance.toFixed(2))} km` : minutes > 0 ? `${Math.round(minutes)} min` : "—")
        : id === "circuit" || id === "force"
          ? `${sessions}`
          : flagMinutes
            ? "Not fully recorded"
            : minutes > 0
              ? `${Math.round(minutes)} min`
              : "—";
    const load = id === "ruck" && breakdown.rucks.loadDistance ? ` · ${Math.round(breakdown.rucks.loadDistance)} ${state.settings.defaultUnit}·km` : "";
    const duration = flagMinutes || (id === "circuit" && sessions > 0 && minutes === 0) ? (id === "run" ? " · running time not fully recorded" : " · time not recorded") : (distanceTypes.includes(id) || id === "circuit" || id === "force") && !noRecordedDistance ? (minutes > 0 ? ` · ${Math.round(minutes)} min` : "") : "";
    const distText = partDistance ? " · some distance missing" : flagDistance ? (id === "force" ? " · distance not fully recorded" : "") : (id === "force" && distance > 0) ? ` · ${Number(distance.toFixed(2))} km` : "";
    const detail = `${sessions} session${sessions === 1 ? "" : "s"}${duration}${distText}${load}`;
    return { id, title, value, detail, dates, empty: sessions === 0 };
  });
}

export function weeklyLoggedLabels(state: TrainingState, today = localDate()): string[] {
  const labels = new Set<string>();
  for (const workout of state.workouts) {
    if (workout.status !== "completed" || !dateInWindow(workout.date, 7, today)) continue;
    if (workout.hyrox && workout.hyrox.segments.some((s) => s.splitMs !== null)) labels.add("HYROX");
    let hasAnyWorkingSet = false;
    for (const ex of workout.exercises) {
      if (ex.sets.some((s) => s.completed && !s.skipped && !s.warmup)) {
        hasAnyWorkingSet = true;
        break;
      }
    }
    if (hasAnyWorkingSet) {
      labels.add(workoutLiftingVolume(workout, state.settings.defaultUnit).countedSets > 0 ? "Strength" : "Bodyweight strength");
    }
    for (const c of workout.cardio) {
      if (hasCompletedActivityWork(c)) {
        const option = WEEKLY_CARD_OPTIONS.find((o) => o.id === c.activityType);
        labels.add(option ? option.label : c.activityType.replace(/_/g, " "));
      }
    }
  }
  return [...labels];
}
