import { useState } from "react";
import { Play, X } from "lucide-react";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { hasCompletedActivityWork, performedDuration } from "../domain/completion";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { ACTIVITY_BUTTONS } from "../domain/quick-log-order";
import { lastWorkouts, quietLine, usualActivities } from "../domain/quiet-week";
import type { AppSettings, CardioEntry, CustomExerciseEntry, WorkoutSession } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";
import { ownActivities, ownPicture } from "./own-activity";
import { blockName, planMeta, usePlanArt } from "./plan-pictures";
import { countLabel, formatDate, orderedWorkoutBlocks } from "./shared";

const HIDDEN_KEY = "coach-loop-quiet-card-hidden";
const hiddenFor = () => { try { return localStorage.getItem(HIDDEN_KEY); } catch { return null; } };

/** "4 exercises", "40 min", or both. */
const shortMeta = (workout: WorkoutSession) => {
  const minutes = workout.cardio.reduce((sum, activity) => sum + (hasCompletedActivityWork(activity) ? performedDuration(activity) ?? 0 : 0), 0);
  return [workout.exercises.length ? countLabel(workout.exercises.length, "exercise") : "", minutes ? `${Math.round(minutes)} min` : ""].filter(Boolean).join(" · ") || planMeta(workout);
};

/** After a week without a workout: how long it has been, a kind word, and one tap to do something familiar. */
export function QuietWeekCard({ days, newestFirst, settings, custom, disabled, again = true, onChoose, onChooseOwn, onRepeat }: {
  days: number; newestFirst: readonly WorkoutSession[]; settings: AppSettings; custom?: readonly CustomExerciseEntry[]; disabled?: boolean;
  /** Off when a split already says what is next. */
  again?: boolean;
  onChoose: (type: CardioEntry["activityType"], crossfit?: boolean) => void; onChooseOwn?: (entry: CustomExerciseEntry) => void; onRepeat?: (id: string) => void;
}) {
  const [hidden, setHidden] = useState(hiddenFor);
  const artFor = usePlanArt();
  const lastId = newestFirst[0]?.id ?? "";
  if (hidden === lastId) return null;
  const iconStyle = settings.exerciseIconStyle ?? "light";
  const usuals = usualActivities(newestFirst, settings, onChooseOwn ? ownActivities(custom) : []);
  const recent = again && onRepeat ? lastWorkouts(newestFirst, usuals.length ? 2 : 3) : [];
  return <section className="quiet-card" aria-labelledby="quiet-title">
    <div className="quiet-head">
      <div><h2 id="quiet-title">{countLabel(days, "day")} since your last workout</h2><p>{quietLine(days)}</p></div>
      <button type="button" className="quiet-close" aria-label="Hide this until after my next workout" onClick={() => { try { localStorage.setItem(HIDDEN_KEY, lastId); } catch { /* Optional preference. */ } setHidden(lastId); }}><X aria-hidden="true" /></button>
    </div>
    {usuals.length > 0 && <><h3>Your usuals</h3><div className="quiet-usuals">{usuals.map((usual) => {
      const label = usual.own ? usual.own.name : ACTIVITY_BUTTONS.find((option) => option.type === usual.button)!.label;
      const svg = usual.own ? ownPicture(usual.own) : usual.button === "crossfit" ? "own-crossfit" : activityTypeSvg(usual.button);
      return <button key={usual.own?.id ?? usual.button} type="button" className="activity-tile" disabled={disabled} onClick={() => usual.own ? onChooseOwn?.(usual.own) : usual.button === "crossfit" ? onChoose("circuit", true) : onChoose(usual.button)}>
        <ExerciseThumb name={label} svg={svg} size={52} iconStyle={iconStyle} /><span>{label}</span>
      </button>;
    })}</div></>}
    {recent.length > 0 && <><h3>Last workouts</h3><ul className="quiet-recent">{recent.map((workout) => {
      const first = orderedWorkoutBlocks(workout)[0], title = workoutDisplayTitle(workout);
      return <li key={workout.id}>
        <button type="button" disabled={disabled} aria-label={`Do ${title} again`} onClick={() => onRepeat!(workout.id)}>
          {first && <ExerciseThumb name={blockName(first)} svg={artFor(first)} size={44} iconStyle={iconStyle} />}
          <span className="quiet-name"><strong>{title}</strong><small>{formatDate(workout.date)} · {shortMeta(workout)}</small></span>
          <b><Play aria-hidden="true" />Again</b>
        </button>
      </li>;
    })}</ul></>}
  </section>;
}
