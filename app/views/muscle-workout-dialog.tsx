import { useMemo, useState } from "react";
import { Play, Plus, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { muscleWorkout } from "../domain/muscle-workout";
import { exercisePlanLine, unbroken } from "../domain/plan-lines";
import { MUSCLE_GROUPS, type MuscleGroup } from "../domain/training-coverage";
import type { TrainingState, WorkoutSession } from "../domain/training-types";
import { BodyCoverageMap } from "./body-coverage-map";
import { coverageLevels } from "./coverage-scale";
import { ExerciseThumb } from "./exercise-thumb";
import { usePlanArt } from "./plan-pictures";

/** Tap muscles, see a workout for them, start it. Nothing is saved before Start. */
export function MuscleWorkoutDialog({ state, today, disabled, onClose, onStart }: { state: TrainingState; today: string; disabled?: boolean; onClose: () => void; onStart: (workout: WorkoutSession) => void }) {
  const [picked, setPicked] = useState<ReadonlySet<MuscleGroup>>(() => new Set());
  const [all, setAll] = useState(false);
  const artFor = usePlanArt();
  const workout = useMemo(() => muscleWorkout(state, [...picked], today), [state, picked, today]);
  const toggle = (muscle: MuscleGroup) => setPicked((current) => { const next = new Set(current); if (!next.delete(muscle)) next.add(muscle); return next; });
  // An empty weight is only worth explaining when there is one.
  const unknown = workout?.exercises.some((exercise) => exercise.sets.some((set) => set.loadType === "weighted" && set.plannedWeight === null));
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="picker-sheet flex flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg">
      <DialogHeader className="shrink-0 px-4 pt-4 pb-2 text-left">
        <DialogTitle className="pr-8 text-xl font-extrabold">Build a workout</DialogTitle>
        <DialogDescription className="text-white/65">Tap what you want to train.</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <BodyCoverageMap coverage={[]} picked={picked} onSelect={toggle} levels={coverageLevels(state.settings)} bodyDiagram={state.settings.bodyDiagram ?? "male"} />
        <div className="muscle-chips" role="group" aria-label="Muscles">
          {/* All names until one is picked. Picking by name keeps them, and without an X there, so no name moves under your finger. */}
          {MUSCLE_GROUPS.filter((muscle) => all || !picked.size || picked.has(muscle)).map((muscle) => <button key={muscle} type="button" className="context-chip" aria-pressed={picked.has(muscle)} onClick={() => { if (!picked.size) setAll(true); toggle(muscle); }}>{muscle}{picked.has(muscle) && !all && <X aria-hidden="true" />}</button>)}
          {picked.size > 0 && <button type="button" className="context-chip" aria-expanded={all} onClick={() => setAll((value) => !value)}>{all ? "Show less" : <><Plus aria-hidden="true" className="mr-1 ml-0!" />More</>}</button>}
        </div>
        {workout && <section className="muscle-plan" aria-labelledby="muscle-plan-title">
          <h3 id="muscle-plan-title">{workout.name}</h3>
          <p>{unknown ? "Your last numbers where you have them. Add your own weight to the rest." : "Exercises you do, with your last weights."}</p>
          <ul>{workout.exercises.map((exercise) => <li key={exercise.id}>
            <ExerciseThumb name={exercise.name} svg={artFor({ type: "exercise", exercise })} size={44} iconStyle={state.settings.exerciseIconStyle ?? "light"} />
            <span><strong>{exercise.name}</strong><small>{unbroken(exercisePlanLine(exercise, { short: true }))}</small></span>
          </li>)}</ul>
        </section>}
      </div>
      <div className="picker-footer"><button type="button" className="today-main-button" disabled={!workout || disabled} onClick={() => { if (workout) onStart(workout); }}><Play aria-hidden="true" /> Start</button></div>
    </DialogContent>
  </Dialog>;
}
