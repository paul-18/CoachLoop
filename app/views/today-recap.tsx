import { ChevronRight, Play, Sparkles } from "lucide-react";
import { hasCompletedActivityWork, performedDuration } from "../domain/completion";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { lastWorkouts } from "../domain/quiet-week";
import { musclesTrained, restedAreas, restedLine, type LastWeek } from "../domain/today-recap";
import type { AppSettings, TrainingState, WorkoutSession } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";
import { blockName, planMeta, usePlanArt } from "./plan-pictures";
import { countLabel, formatDate, historyLine, orderedWorkoutBlocks } from "./shared";

/** "4 exercises", "40 min", or both. */
const shortMeta = (workout: WorkoutSession) => {
  const minutes = workout.cardio.reduce((sum, activity) => sum + (hasCompletedActivityWork(activity) ? performedDuration(activity) ?? 0 : 0), 0);
  const lifts = workout.exercises.filter((exercise) => exercise.sets.some((set) => set.completed && !set.skipped)).length;
  return [lifts ? countLabel(lifts, "exercise") : "", minutes ? `${Math.round(minutes)} min` : ""].filter(Boolean).join(" · ") || planMeta(workout);
};

/** The last workouts, each one tap away from doing it again. */
export function AgainRows({ workouts, iconStyle, disabled, onRepeat }: {
  workouts: readonly WorkoutSession[]; iconStyle: NonNullable<AppSettings["exerciseIconStyle"]>; disabled?: boolean; onRepeat: (id: string) => void;
}) {
  const artFor = usePlanArt();
  return <ul className="quiet-recent">{workouts.map((workout) => {
    const first = orderedWorkoutBlocks(workout)[0], title = workoutDisplayTitle(workout);
    return <li key={workout.id}>
      <button type="button" disabled={disabled} aria-label={`Do ${title} again`} onClick={() => onRepeat(workout.id)}>
        {first && <ExerciseThumb name={blockName(first)} svg={artFor(first)} size={44} iconStyle={iconStyle} />}
        <span className="quiet-name"><strong>{title}</strong><small>{formatDate(workout.date)} · {shortMeta(workout)}</small></span>
        <b><Play aria-hidden="true" />Again</b>
      </button>
    </li>;
  })}</ul>;
}

/** Fills Today between workouts, when no plan and no split says what is next. */
export function DoOneAgain({ newestFirst, settings, disabled, onRepeat }: { newestFirst: readonly WorkoutSession[]; settings: AppSettings; disabled?: boolean; onRepeat: (id: string) => void }) {
  const recent = lastWorkouts(newestFirst, 2);
  if (!recent.length) return null;
  return <section className="recap-card" aria-labelledby="again-title"><h2 id="again-title">Do one again</h2><AgainRows workouts={recent} iconStyle={settings.exerciseIconStyle ?? "light"} disabled={disabled} onRepeat={onRepeat} /></section>;
}

/** Last week's result, so good work is still there on Monday. */
export function LastWeekCard({ week }: { week: LastWeek }) {
  const tiles = [
    { value: week.workouts, label: week.workouts === 1 ? "workout" : "workouts" },
    ...(week.sets ? [{ value: week.sets, label: week.sets === 1 ? "set" : "sets" }] : []),
    ...(week.minutes && (!week.sets || !week.bests) ? [{ value: week.minutes, label: "min cardio" }] : []),
    ...(week.bests ? [{ value: week.bests, label: week.bests === 1 ? "new best" : "new bests" }] : []),
  ];
  return <section className="recap-card" aria-labelledby="last-week-title">
    <h2 id="last-week-title">Last week</h2>
    <dl className="recap-tiles">{tiles.map((tile) => <div key={tile.label}><dt>{tile.label}</dt><dd>{tile.value.toLocaleString()}</dd></div>)}</dl>
    {week.best && <p className="recap-best"><Sparkles aria-hidden="true" /><span>{week.best.title}: <b>{week.best.result}</b></span></p>}
  </section>;
}

/** After training: what was done today, and which muscles are fresh for next time. */
export function DoneToday({ state, today, workouts, muscles, rested, onHistory, onOpenWorkout }: {
  state: TrainingState; today: string; workouts: readonly WorkoutSession[]; muscles: boolean; rested: boolean; onHistory: () => void; onOpenWorkout?: (id: string) => void;
}) {
  const several = workouts.length > 1;
  const trained = muscles ? musclesTrained(state, workouts, several ? 4 : 3) : [];
  const line = rested ? restedLine(restedAreas(state, today)) : "";
  const label = <small className="done-label">✓ Logged today</small>;
  const chips = trained.length > 0 && <span className="done-muscles">{trained.map((muscle) => <i key={muscle}>{muscle}</i>)}</span>;
  return <>
    <section className={`today-done-strip ${several ? "is-several" : ""}`} data-v152="today-done-strip" aria-label="Completed today">
      {several && label}
      {workouts.map((workout) => <button key={workout.id} type="button" onClick={() => several && onOpenWorkout ? onOpenWorkout(workout.id) : onHistory()}>
        <span className="min-w-0">
          {!several && label}
          <strong>{workoutDisplayTitle(workout)}</strong>
          <small>{historyLine(workout)}</small>
          {!several && chips}
        </span>
        <ChevronRight aria-hidden="true" />
      </button>)}
      {several && chips}
    </section>
    {line && <section className="recap-card" aria-labelledby="rested-title"><h2 id="rested-title">Rested and ready</h2><p>{line}</p></section>}
  </>;
}
