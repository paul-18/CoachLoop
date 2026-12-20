import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("v159 domain & merge: cloud-sync preserves unrelated legacy benchmark result, exerciseComparisons merges duplicate exercise blocks in one workout", async () => {
  const { mergeTrainingStates } = await import("../app/persistence/cloud-sync");
  const { exerciseComparisons } = await import("../app/domain/exercise-comparison");
  const { defaultState, makeExercise, makeSet, makeWorkout } = await import("../app/domain/training-types");

  // 1. Unrelated tombstone on Device B does not wipe Device A's unmigrated legacy benchmark result
  const deviceA = defaultState();
  deviceA.benchmarks = [
    {
      id: "bm-1",
      name: "5K Run",
      protocol: "",
      result: "20:00",
      testedOn: "2026-01-10",
      retestDays: null,
      updatedAt: "2026-01-10T10:00:00.000Z",
    },
  ];
  const deviceB = defaultState();
  deviceB.benchmarks = [
    {
      id: "bm-1",
      name: "5K Run",
      protocol: "",
      result: "19:30",
      testedOn: "2026-02-01",
      attempts: [
        { id: "att-feb", date: "2026-02-01", result: "19:30", protocol: "", updatedAt: "2026-02-01T10:00:00.000Z" },
      ],
      deletedAttemptIds: ["att-other"],
      retestDays: null,
      updatedAt: "2026-02-05T10:00:00.000Z",
    },
  ];
  const merged = mergeTrainingStates(deviceA, deviceB);
  const attempts = merged.benchmarks?.[0]?.attempts ?? [];
  assert.equal(attempts.some((a) => a.date === "2026-01-10" && a.result === "20:00"), true);
  assert.equal(attempts.some((a) => a.date === "2026-02-01" && a.result === "19:30"), true);

  // 2. Duplicate exercise blocks in the same workout merge into 1 session in exerciseComparisons
  const state = defaultState();
  state.workouts = [
    {
      ...makeWorkout("lb", 90, "Double Bench Day"),
      id: "w-double",
      date: "2026-12-18",
      status: "completed" as const,
      completedAt: "2026-12-18T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Barbell Bench Press"),
          id: "ex-1",
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 185, actualWeight: 185, plannedReps: "5", actualReps: "5", completed: true })],
        },
        {
          ...makeExercise("lb", 90, "Barbell Bench Press"),
          id: "ex-2",
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 205, actualWeight: 205, plannedReps: "5", actualReps: "5", completed: true })],
        },
      ],
      cardio: [],
    },
  ];
  const comps = exerciseComparisons(state, "lb", "2026-12-20");
  const bench = comps.find((c) => /bench/i.test(c.name));
  assert.ok(bench);
  assert.equal(bench.previous, null);
  assert.equal(bench.latest.display, "205 lb × 5");
  assert.equal(bench.trendLabel, null);
});

test("v159 UI: QuickActivityReview catches onFinish error without nested <main>, CoachView handles free-text energy safely, WorkoutEditor quick-pick chips exclude New exercise", async () => {
  const dom = environment();
  let root: { unmount: () => void; render: (node: any) => void } | null = null;
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { QuickActivityReview } = await import("../app/views/quick-activity-review");
    const { CoachView } = await import("../app/views/coach-view");
    const { WorkoutEditor } = await import("../app/views/workout-editor");
    const { defaultCoachDraft } = await import("../app/domain/coach-draft");
    const { defaultState, localDate, makeCardio, makeBlankWorkout } = await import("../app/domain/training-types");

    const today = localDate();
    const run = { ...makeCardio("run", "Run"), actualDurationMin: 25 };
    const quickWorkout = {
      id: "w-quick-err",
      name: "Run",
      date: today,
      timezone: "UTC",
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      completedAt: null,
      skippedAt: null,
      skipReason: "",
      status: "active" as const,
      exercises: [],
      cardio: [run],
      notes: "",
      coachNotes: "",
      sessionRpe: "",
      isTemplate: false,
      blockOrder: [{ type: "activity" as const, id: run.id }],
      source: "manual" as const,
    };

    const container = document.getElementById("root")!;
    root = createRoot(container);

    // 1. QuickActivityReview catches rejected onFinish and uses <div> instead of <main>
    root.render(
      React.createElement(QuickActivityReview, {
        workout: quickWorkout,
        unit: "lb",
        onUpdate: () => {},
        onFinish: async () => { throw new Error("Disk full"); },
        onBack: () => {},
        onOpenFullEditor: () => {},
      }),
    );
    await until(() => container.querySelector(".workout-shell .workout-main"));
    assert.equal(container.querySelector("main.workout-main"), null);
    const saveBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Save run")) as HTMLButtonElement;
    saveBtn.click();
    await until(() => container.querySelector('[role="alert"]'));
    assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Disk full/);

    // 2. CoachView handles free-text energy ("7/10") without NaN or "7/10/10"
    const s = defaultState();
    const freeTextDraft = { ...defaultCoachDraft(today), energy: "7/10" };
    root.render(
      React.createElement(CoachView, {
        state: s,
        draft: freeTextDraft,
        onDraftChange: () => {},
        onClearDraft: () => {},
        onBuild: () => {},
        onImport: () => {},
      }),
    );
    await until(() => container.querySelector('input[type="range"]'));
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    assert.equal(slider.value, "5");
    const energyBtnText = container.querySelector('button[aria-label*="Energy"]')?.textContent ?? "";
    assert.doesNotMatch(energyBtnText, /7\/10\/10/);
    assert.match(energyBtnText, /7\/10 ×/);

    // 3. WorkoutEditor quick-pick chips exclude "New exercise" and hide on named exercises
    const blank = makeBlankWorkout("lb", 90);
    s.workouts = [blank];
    root.render(
      React.createElement(WorkoutEditor, {
        workout: blank,
        state: s,
        onIncrement: () => {},
        onUpdateSettings: () => {},
        onUpdate: () => {},
        onFinish: async () => true,
        onBack: () => {},
      }),
    );
    await until(() => container.querySelector('[aria-label="Exercise quick picks"]'));
    const chipsText = container.querySelector('[aria-label="Exercise quick picks"]')?.textContent ?? "";
    assert.doesNotMatch(chipsText, /New exercise/);
    assert.match(chipsText, /Barbell Bench Press/);
  } finally {
    root?.unmount();
    dom.window.close();
  }
});
