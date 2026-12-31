import assert from "node:assert/strict";
import test from "node:test";
import { nextOpenBlock, nextOpenSet, nextRestTarget, roundsBeforeSwap, shouldAutoStartRestForSet, supersetGroupExercises } from "../app/domain/completion";
import { supersetCue } from "../app/domain/superset-guide";
import { makeSet, type ExerciseBlock, type WorkoutSession } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";

const NAMES = ["Barbell Row", "Barbell Curl", "Lat Pulldown"], SWAPS = ["Hammer Curl", "Cable Row", "Goblet Squat", "Leg Press", "Face Pull"];
const exercise = (index: number, sets: Array<{ warmup?: boolean; dropSet?: boolean }>, restSec = 20): ExerciseBlock => ({
  id: `ex-${index}`, name: NAMES[index]!, restSec, supersetId: "s", coachNotes: "", personalNotes: "", updatedAt: "2026-12-31T10:00:00.000Z",
  sets: sets.map((set) => makeSet("lb", { plannedReps: "8", plannedWeight: 95, loadType: "weighted", weightMode: "total", ...set })),
} as unknown as ExerciseBlock);
const session = (exercises: ExerciseBlock[]): WorkoutSession => ({
  id: "w", title: "Swap", date: "2026-12-31", status: "active", completedAt: null, notes: "", exercises, cardio: [],
  blockOrder: exercises.map((item) => ({ type: "exercise", id: item.id })), createdAt: "2026-12-31T10:00:00.000Z", updatedAt: "2026-12-31T10:00:00.000Z",
} as unknown as WorkoutSession);
const tick = (workout: WorkoutSession, exerciseId: string, setId: string): WorkoutSession => ({ ...workout, exercises: workout.exercises.map((item) => item.id !== exerciseId ? item : { ...item, sets: item.sets.map((set) => set.id === setId ? { ...set, completed: true, actualReps: "8" } : set) }) });

/** What the screen says for the next set: which place in the superset, the line above it, and whether rest follows. */
function step(workout: WorkoutSession) {
  const block = nextOpenBlock(workout);
  if (block?.type !== "exercise") return undefined;
  const group = supersetGroupExercises(workout, "s"), set = nextOpenSet(block.exercise.sets)!, place = group.findIndex((item) => item.id === block.exercise.id);
  const after = tick(workout, block.exercise.id, set.id), done = after.exercises.find((item) => item.id === block.exercise.id)!;
  const rest = shouldAutoStartRestForSet(done, set.id, supersetGroupExercises(after, "s"), roundsBeforeSwap(after)), next = nextRestTarget(workout, block.exercise.id, set.id);
  const nextPlace = next?.type === "exercise" ? group.findIndex((item) => item.id === next.exercise.id) : -1;
  return { exerciseId: block.exercise.id, after, seen: `A${place + 1} ${set.warmup ? "W" : set.dropSet ? "D" : ""} | ${supersetCue(workout, group, block.exercise.id, set.id)} | rest ${rest} | then A${nextPlace + 1}` };
}

test("v245: swapping in round 2 keeps the round, so the first exercise is next", () => {
  let workout = session([0, 1, 2].map((index) => exercise(index, [{}, {}])));
  for (const at of [0, 1, 2]) workout = tick(workout, `ex-${at}`, workout.exercises[at]!.sets[0]!.id);
  workout = substituteExercise(workout, "ex-1", "Hammer Curl", "lb", { reason: "gym_busy" });
  const seen: string[] = [];
  for (let now = step(workout); now; now = step(workout)) { seen.push(now.seen); workout = now.after; }
  assert.deepEqual(seen, [
    "A1  | Then straight to A2, no rest. | rest false | then A2",
    "A2  | Straight from A1, no rest. Then A3. | rest false | then A3",
    "A3  | Straight from A2, no rest. | rest false | then A0",
  ]);
});

test("v245: a swap at any moment never changes the order, the lines or the rests", () => {
  let seed = 245;
  const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % count; };
  let swaps = 0;
  for (let run = 0; run < 1500; run += 1) {
    const shape = Array.from({ length: 2 + random(2) }, () => [
      ...Array.from({ length: random(3) }, () => ({ warmup: true })),
      ...Array.from({ length: 1 + random(4) }, () => random(5) === 0 ? [{}, { dropSet: true }] : [{}]).flat(),
    ]);
    const rests = shape.map(() => random(3) * 30);
    const build = () => session(shape.map((sets, index) => exercise(index, sets, rests[index])));
    let plain = build(), swapped = build();
    for (let turn = 0; turn < 60; turn += 1) {
      if (random(4) === 0) {
        const open = supersetGroupExercises(swapped, "s").filter((item) => item.sets.some((set) => !set.completed));
        const pick = open[random(open.length || 1)], name = [...SWAPS, ...NAMES][random(SWAPS.length + NAMES.length)]!;
        if (pick && !swapped.exercises.some((item) => item.name === name)) { swapped = substituteExercise(swapped, pick.id, name, "lb", { reason: "gym_busy" }); swaps += 1; }
      }
      const a = step(plain), b = step(swapped);
      assert.equal(b?.seen, a?.seen, `run ${run}, turn ${turn}: ${JSON.stringify(shape)} ${swapped.exercises.map((item) => item.name).join(", ")}`);
      if (!a || !b) break;
      plain = a.after; swapped = b.after;
    }
  }
  assert.ok(swaps > 2000, String(swaps));
});
