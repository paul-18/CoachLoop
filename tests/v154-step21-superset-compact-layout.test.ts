import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 21: active superset partner cards show compact active set by default with expandable full set list", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { WorkoutEditor } = await import("../app/views/workout-editor");
    const { defaultState, makeExercise, makeSet, makeWorkout } = await import("../app/domain/training-types");

    const state = defaultState();
    const a1 = {
      ...makeExercise("lb", 90, "Bench Press"),
      id: "ex-a1",
      supersetId: "ss-1",
      sets: [
        makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
        makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
        makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
      ],
    };
    const a2 = {
      ...makeExercise("lb", 90, "Barbell Row"),
      id: "ex-a2",
      supersetId: "ss-1",
      sets: [
        makeSet("lb", { plannedReps: "10", plannedWeight: 155, loadType: "weighted" }),
        makeSet("lb", { plannedReps: "10", plannedWeight: 155, loadType: "weighted" }),
        makeSet("lb", { plannedReps: "10", plannedWeight: 155, loadType: "weighted" }),
      ],
    };

    const w = {
      ...makeWorkout("lb", 90, "Superset Upper"),
      id: "w-ss-compact",
      status: "active" as const,
      exercises: [a1, a2],
      cardio: [],
      blockOrder: [
        { type: "exercise" as const, id: "ex-a1" },
        { type: "exercise" as const, id: "ex-a2" },
      ],
    };
    state.workouts = [w];
    state.activeWorkoutId = w.id;

    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(WorkoutEditor, {
        state,
        workout: w,
        onBack: () => {},
        onUpdate: () => {},
        onIncrement: () => {},
        onFinish: async () => true,
        onDiscard: async () => true,
      } as any),
    );

    await until(() => container.querySelector('input[value="Barbell Row"]'), "superset cards rendered");
    // Compact mode renders only 1 active set per partner (2 total set rows instead of 6)
    const initialSetRows = container.querySelectorAll(".set-row").length;
    assert.equal(initialSetRows, 2);

    const expandBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Show all 3 sets"),
    );
    assert.ok(expandBtn, "Show all 3 sets toggle exists");
    expandBtn.click();

    await until(() => container.querySelectorAll(".set-row").length === 4, "expanded first partner sets");
    assert.ok(
      [...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Show active set only")),
    );

    root.unmount();
  } finally {
    dom.window.close();
  }
});
