import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 23: + Add exercise creates blank plannedReps ('') mid imported/template workouts without mutating makeSet defaults", async () => {
  const { makeSet } = await import("../app/domain/training-types");
  assert.equal(makeSet("lb").plannedReps, "8");

  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { WorkoutEditor } = await import("../app/views/workout-editor");
    const { defaultState, makeExercise, makeWorkout } = await import("../app/domain/training-types");

    const state = defaultState();
    const w = {
      ...makeWorkout("lb", 90, "Imported Workout"),
      id: "w-imp",
      source: "fitlog" as const,
      templateId: "tpl-1",
      status: "active" as const,
      exercises: [makeExercise("lb", 90, "Squat")],
      cardio: [],
    };
    w.blockOrder = [{ type: "exercise", id: w.exercises[0].id }];
    state.workouts = [w];
    state.activeWorkoutId = w.id;

    let updated = w;
    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(WorkoutEditor, {
        state,
        workout: w,
        onBack: () => {},
        onUpdate: (next: typeof w) => { updated = next; },
        onIncrement: () => {},
        onFinish: async () => true,
        onDiscard: async () => true,
      } as any),
    );

    await until(() => [...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Add exercise")));
    const addBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Add exercise"))!;
    addBtn.click();
    await until(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => b.textContent?.includes("Blank exercise")));
    ([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes("Blank exercise")) as HTMLButtonElement).click();

    await until(() => updated.exercises.length === 2, "new exercise added");
    assert.equal(updated.exercises[1].sets[0].plannedReps, "");
    assert.equal(updated.exercises[1].sets[1].plannedReps, "");
    assert.equal(updated.exercises[1].sets[2].plannedReps, "");
    root.unmount();
  } finally {
    dom.window.close();
  }
});
