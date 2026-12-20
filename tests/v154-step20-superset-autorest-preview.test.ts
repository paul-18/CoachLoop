import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { shouldAutoStartRestForSet } from "../app/domain/completion";
import { makeExercise, makeSet } from "../app/domain/training-types";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("Step 20: superset auto-rest defers until final partner in round completes, and rest bar shows next weight/reps", async () => {
  const a1 = {
    ...makeExercise("lb", 90, "Bench Press"),
    id: "ex-a1",
    supersetId: "ss-1",
    sets: [
      makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
      makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
    ],
  };
  const a2 = {
    ...makeExercise("lb", 90, "Rear Delt Fly"),
    id: "ex-a2",
    supersetId: "ss-1",
    sets: [
      makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
      makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
    ],
  };

  // Completing A1 round 0 while A2 round 0 is open -> defers auto-rest (false)
  a1.sets[0] = { ...a1.sets[0], completed: true, actualReps: "8" };
  assert.equal(shouldAutoStartRestForSet(a1, a1.sets[0].id, [a1, a2]), false);

  // Completing A2 round 0 -> A1 round 0 is done and round 1 is open -> starts auto-rest (true)
  a2.sets[0] = { ...a2.sets[0], completed: true, actualReps: "15" };
  assert.equal(shouldAutoStartRestForSet(a2, a2.sets[0].id, [a1, a2]), true);

  // Completing final round (A1 round 1 then A2 round 1) -> no open sets left -> false
  a1.sets[1] = { ...a1.sets[1], completed: true, actualReps: "8" };
  assert.equal(shouldAutoStartRestForSet(a1, a1.sets[1].id, [a1, a2]), false);
  a2.sets[1] = { ...a2.sets[1], completed: true, actualReps: "15" };
  assert.equal(shouldAutoStartRestForSet(a2, a2.sets[1].id, [a1, a2]), false);

  // Live WorkoutEditor rest bar shows Next: Rear Delt Fly · Set 1 · 20 lb each × 15
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { WorkoutEditor } = await import("../app/views/workout-editor");
    const { defaultState, makeWorkout } = await import("../app/domain/training-types");

    const state = defaultState();
    const w = {
      ...makeWorkout("lb", 90, "Upper"),
      id: "w-ss",
      status: "active" as const,
      exercises: [
        {
          ...a1,
          sets: [
            makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
            makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" }),
          ],
        },
        {
          ...a2,
          sets: [
            makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
            makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
          ],
        },
      ],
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
    const Harness = () => {
      const [current, setCurrent] = React.useState(w);
      return React.createElement(WorkoutEditor, {
        state: { ...state, workouts: [current] },
        workout: current,
        onBack: () => {},
        onUpdate: setCurrent,
        onIncrement: () => {},
        onFinish: async () => true,
        onDiscard: async () => true,
        onUpdateSettings: () => {},
      } as any);
    };
    root.render(React.createElement(Harness));
    await until(() => container.querySelector('input[value="Rear Delt Fly"]'), "Rear Delt Fly rendered");
    const startRestBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Start rest"),
    );
    assert.ok(startRestBtn, "Manual Start rest fallback exists");
    startRestBtn.click();
    await until(() => container.querySelector(".rest-next")?.textContent?.includes("20 lb each"), "rest-next renders");
    assert.match(container.querySelector(".rest-next")?.textContent ?? "", /Next:\s*Rear Delt Fly · Set 1 · 20 lb each × 15/);
    root.unmount();
  } finally {
    dom.window.close();
  }
});
