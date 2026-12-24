import { activityTypeSvg, findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog } from "../domain/exercise-catalog";
import { activityPlanLine, exercisePlanLine, unbroken } from "../domain/plan-lines";
import type { WorkoutSession } from "../domain/training-types";
import { useEffect, useState } from "react";
import { ExerciseThumb } from "./exercise-thumb";
import { countLabel, orderedWorkoutBlocks, type OrderedWorkoutBlock } from "./shared";

/** "4 exercises · 2 activities · 14 sets", leaving out whatever a plan does not have. */
export function planMeta(workout: Pick<WorkoutSession, "exercises" | "cardio">): string {
  const sets = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
  return [
    workout.exercises.length ? countLabel(workout.exercises.length, "exercise") : "",
    workout.cardio.length ? countLabel(workout.cardio.length, "activity", "activities") : "",
    sets ? countLabel(sets, "set") : "",
  ].filter(Boolean).join(" · ") || "Nothing in it yet";
}

export const blockName = (block: OrderedWorkoutBlock) => (block.type === "exercise" ? block.exercise : block.activity).name;

/** Finds the drawing for each row; anything without one shows its initials. */
export function usePlanArt() {
  const [catalog, setCatalog] = useState(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    if (getCachedExerciseCatalog()) return;
    let live = true;
    void loadExerciseCatalog().then((items) => { if (live) setCatalog(items); });
    return () => { live = false; };
  }, []);
  return (block: OrderedWorkoutBlock) => findCatalogMatch(blockName(block), catalog)?.svg || (block.type === "activity" ? activityTypeSvg(block.activity.activityType) : "");
}

/** Today's plan at a glance: the first four things to do with their targets, then how many more. */
export function PlanList({ workout, iconStyle, id, limit = 4 }: { workout: WorkoutSession; iconStyle: "light" | "dark"; id?: string; limit?: number }) {
  const artFor = usePlanArt();
  const blocks = orderedWorkoutBlocks(workout);
  if (!blocks.length) return <span id={id} className="today-hero-meta">{workout.hyrox ? "HYROX simulation" : planMeta(workout)}</span>;
  return <span id={id} className="plan-list">
    {blocks.slice(0, limit).map((block) => <span key={`${block.type}-${block.type === "exercise" ? block.exercise.id : block.activity.id}`} className="plan-list-row">
      <ExerciseThumb name={blockName(block)} svg={artFor(block)} size={36} iconStyle={iconStyle} />
      <span className="plan-list-name">{blockName(block)}</span>{" "}
      <span className="plan-list-target">{unbroken(block.type === "exercise" ? exercisePlanLine(block.exercise, { short: true }) : activityPlanLine(block.activity, { short: true }))}</span>
    </span>)}
    {blocks.length > limit && <span className="plan-list-more">+{blocks.length - limit} more</span>}
  </span>;
}
