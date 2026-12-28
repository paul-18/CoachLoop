import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { exerciseIdentity } from "../app/domain/exercise-identity";
import { muscleWorkout, USUAL_CHOICES } from "../app/domain/muscle-workout";
import { MUSCLE_GROUPS, type MuscleGroup } from "../app/domain/training-coverage";
import { defaultState, makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";

const done = (name: string, date: string, weight = 100): WorkoutSession => ({ ...makeWorkout("lb", 90, "Gym"), date, status: "completed", completedAt: `${date}T10:00:00.000Z`, cardio: [], exercises: [{ ...makeExercise("lb", 90, name), sets: [makeSet("lb", { plannedReps: "5", plannedWeight: weight, actualReps: "5", actualWeight: weight, completed: true })] }] });
const offered = (workouts: WorkoutSession[], muscle: MuscleGroup) => muscleWorkout({ ...defaultState(), workouts }, [muscle], "2026-12-28")!.exercises.map((exercise) => exercise.name);

test("v227: Pick muscles never offers one exercise under two names", () => {
  assert.deepEqual(offered([done("Back Squat", "2026-12-20")], "Quads"), ["Back Squat", "Leg Press Machine", "Leg Extension Machine"]);
  assert.deepEqual(offered([done("Hip Thrust", "2026-12-20"), done("Barbell Hip Thrust", "2026-12-10")], "Glutes"), ["Hip Thrust", "Dumbbell Glute Bridge", "Hip Abductor Machine"], "the name used last");
});

test("v227: every other name in the exercise list is known", () => {
  const list = JSON.parse(readFileSync(new URL("../public/assets/exercises/exercises.json", import.meta.url), "utf8")) as Array<{ slug: string; name: string; aliases: string[] }> | { exercises: Array<{ slug: string; name: string; aliases: string[] }> };
  const items = Array.isArray(list) ? list : list.exercises;
  for (const muscle of MUSCLE_GROUPS) for (const usual of USUAL_CHOICES[muscle]) {
    const item = items.find((entry) => entry.slug === usual.slug)!;
    for (const name of [item.name, ...item.aliases]) {
      if (exerciseIdentity(name) === exerciseIdentity(usual.name)) continue;
      const names = offered([done(name, "2026-12-20")], muscle);
      assert.ok(!names.includes(usual.name), `${name} and ${usual.name} are the same exercise`);
    }
  }
});
