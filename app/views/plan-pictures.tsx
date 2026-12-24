import { activityTypeSvg, findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog } from "../domain/exercise-catalog";
import type { WorkoutSession } from "../domain/training-types";
import { useEffect, useState } from "react";
import { ExerciseThumb } from "./exercise-thumb";
import { countLabel } from "./shared";

/** "4 exercises · 2 activities · 14 sets", leaving out whatever a plan does not have. */
export function planMeta(workout: Pick<WorkoutSession, "exercises" | "cardio">): string {
  const sets = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
  return [
    workout.exercises.length ? countLabel(workout.exercises.length, "exercise") : "",
    workout.cardio.length ? countLabel(workout.cardio.length, "activity", "activities") : "",
    sets ? countLabel(sets, "set") : "",
  ].filter(Boolean).join(" · ") || "Nothing in it yet";
}

/** The first few exercises of a plan as pictures, in workout order. Anything without a drawing shows its initials. */
export function PlanPictures({ workout, iconStyle, limit = 5 }: { workout: WorkoutSession; iconStyle: "light" | "dark"; limit?: number }) {
  const [catalog, setCatalog] = useState(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    if (getCachedExerciseCatalog()) return;
    let live = true;
    void loadExerciseCatalog().then((items) => { if (live) setCatalog(items); });
    return () => { live = false; };
  }, []);
  const byId = new Map<string, { name: string; svg: string }>([
    ...workout.exercises.map((item) => [item.id, { name: item.name, svg: findCatalogMatch(item.name, catalog)?.svg ?? "" }] as const),
    ...workout.cardio.map((item) => [item.id, { name: item.name, svg: findCatalogMatch(item.name, catalog)?.svg || activityTypeSvg(item.activityType) }] as const),
  ]);
  const order = workout.blockOrder.flatMap((block) => byId.has(block.id) ? [block.id] : []);
  const ids = [...new Set([...order, ...byId.keys()])];
  if (!ids.length) return null;
  const shown = ids.length > limit ? limit - 1 : limit;
  return <span className="plan-pictures" aria-hidden="true">
    {ids.slice(0, shown).map((id) => <ExerciseThumb key={id} name={byId.get(id)!.name} svg={byId.get(id)!.svg} size={52} iconStyle={iconStyle} />)}
    {ids.length > limit && <span className="plan-pictures-more">+{ids.length - shown}</span>}
  </span>;
}
