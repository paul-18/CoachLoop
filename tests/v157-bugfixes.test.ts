import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("v157: exerciseComparisons distinguishes previous vs latest, and includeFitlogRules works in new/continue/templates", async () => {
  const { exerciseComparisons } = await import("../app/domain/exercise-comparison");
  const { buildCoachPrompt } = await import("../app/interchange/coach-export");
  const { defaultCoachDraft, resolveCoachOptionsFromDraft } = await import("../app/domain/coach-draft");
  const { defaultState, makeExercise, makeSet, makeWorkout } = await import("../app/domain/training-types");

  const today = "2026-12-20";
  const state = defaultState();
  state.workouts = [
    {
      ...makeWorkout("lb", 90, "Day 1"),
      id: "w-1",
      date: "2026-12-10",
      status: "completed" as const,
      completedAt: "2026-12-10T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Squat"),
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 225, actualWeight: 225, plannedReps: "5", actualReps: "5", completed: true })],
        },
        {
          ...makeExercise("lb", 90, "Overhead Press"),
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 115, actualWeight: 115, plannedReps: "5", actualReps: "5", completed: true })],
        },
      ],
      cardio: [],
    },
    {
      ...makeWorkout("lb", 90, "Day 2"),
      id: "w-2",
      date: "2026-12-14",
      status: "completed" as const,
      completedAt: "2026-12-14T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Squat"),
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 245, actualWeight: 245, plannedReps: "5", actualReps: "5", completed: true })],
        },
      ],
      cardio: [],
    },
    {
      ...makeWorkout("lb", 90, "Day 3"),
      id: "w-3",
      date: "2026-12-18",
      status: "completed" as const,
      completedAt: "2026-12-18T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Squat"),
          sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 235, actualWeight: 235, plannedReps: "5", actualReps: "5", completed: true })],
        },
      ],
      cardio: [],
    },
  ];

  const comps = exerciseComparisons(state, "lb", today);
  const squat = comps.find((c) => /squat/i.test(c.name));
  const press = comps.find((c) => /overhead press/i.test(c.name));
  assert.ok(squat && press);
  assert.equal(squat.previous?.display, "245 lb × 5");
  assert.equal(squat.latest.display, "235 lb × 5");
  assert.equal(squat.best.display, "245 lb × 5");
  assert.equal(press.previous, null);
  assert.equal(press.latest.display, "115 lb × 5");

  for (const mode of ["new", "continue"] as const) {
    const compact = buildCoachPrompt(
      state,
      resolveCoachOptionsFromDraft({ ...defaultCoachDraft(today), mode, includeFitlogRules: false }, state, today),
      today,
    );
    assert.doesNotMatch(compact, /OUTPUT FORMAT — mandatory/);
    assert.match(compact, /\[FITLOG:3\]\.\.\.\[\/FITLOG\]/);
  }
  const templatesCompact = buildCoachPrompt(
    state,
    {
      ...resolveCoachOptionsFromDraft({ ...defaultCoachDraft(today), includeFitlogRules: false }, state, today),
      planKind: "templates",
    },
    today,
  );
  assert.doesNotMatch(templatesCompact, /OUTPUT FORMAT — mandatory/);
  assert.match(templatesCompact, /\[FITLOG:3\]\.\.\.\[\/FITLOG\]/);
});

test("v157 UI: QuickActivityReview validates effort/empty save, uses .workout-main/.in-demo, Today card below Quick log, and CoachView shows FITLOG toggle", async () => {
  const dom = environment();
  let root: { unmount: () => void; render: (node: any) => void } | null = null;
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { QuickActivityReview } = await import("../app/views/quick-activity-review");
    const { TodayView } = await import("../app/views/today-view");
    const { CoachView } = await import("../app/views/coach-view");
    const { defaultState, localDate, makeCardio, makeWorkout } = await import("../app/domain/training-types");
    const { defaultCoachDraft } = await import("../app/domain/coach-draft");

    const today = localDate();
    const ruck = makeCardio("ruck", "Ruck");
    const activeRuck = {
      ...makeWorkout("lb", 90, "Ruck"),
      id: "w-quick-ruck",
      date: today,
      status: "active" as const,
      exercises: [],
      cardio: [ruck],
      blockOrder: [{ type: "activity" as const, id: ruck.id }],
    };

    let updateCalls = 0;
    let finishCalls = 0;
    const container = document.getElementById("root")!;
    root = createRoot(container);

    // 1. Empty save blocked + .workout-main + .in-demo
    root.render(
      React.createElement(QuickActivityReview, {
        workout: activeRuck,
        unit: "lb",
        demoMode: true,
        onUpdate: () => { updateCalls += 1; },
        onFinish: async () => { finishCalls += 1; return true; },
        onBack: () => {},
        onOpenFullEditor: () => {},
      }),
    );

    await until(() => container.querySelector(".workout-shell.in-demo .workout-main"));
    const saveBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Save ruck")) as HTMLButtonElement;
    saveBtn.click();
    await until(() => container.querySelector('[role="alert"]'));
    assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Enter a duration, distance, or note/);
    assert.equal(finishCalls, 0);
    assert.equal(updateCalls, 0);

    // 2. Invalid effort blocked
    const invalidEffortWorkout = {
      ...activeRuck,
      cardio: [{ ...ruck, actualDurationMin: 30, effort: "12" }],
    };
    root.render(
      React.createElement(QuickActivityReview, {
        workout: invalidEffortWorkout,
        unit: "lb",
        demoMode: false,
        onUpdate: () => { updateCalls += 1; },
        onFinish: async () => { finishCalls += 1; return true; },
        onBack: () => {},
        onOpenFullEditor: () => {},
      }),
    );
    await until(() => !container.querySelector(".workout-shell.in-demo") && (container.querySelector('input[placeholder="7"]') as HTMLInputElement | null)?.value === "12");
    const saveBtn2 = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Save ruck")) as HTMLButtonElement;
    saveBtn2.click();
    await until(() => container.querySelector('[role="alert"]'));
    assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Effort must be between 1 and 10/);
    assert.equal(finishCalls, 0);

    // 3. Valid save calls onFinish without premature onUpdate
    const validWorkout = {
      ...activeRuck,
      cardio: [{ ...ruck, actualDurationMin: 30, effort: "7.5" }],
    };
    root.render(
      React.createElement(QuickActivityReview, {
        workout: validWorkout,
        unit: "lb",
        onUpdate: () => { updateCalls += 1; },
        onFinish: async () => { finishCalls += 1; return true; },
        onBack: () => {},
        onOpenFullEditor: () => {},
      }),
    );
    await until(() => (container.querySelector('input[placeholder="7"]') as HTMLInputElement | null)?.value === "7.5");
    const saveBtn3 = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Save ruck")) as HTMLButtonElement;
    saveBtn3.click();
    await until(() => finishCalls === 1 && !container.querySelector('[role="alert"]'));
    assert.equal(updateCalls, 0);

    // 4. Today weekly summary card is at the top, above the log button, and has no "Last:" text
    const sToday = defaultState();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = localDate(yesterday);
    sToday.workouts = [
      { ...activeRuck, date: yesterdayStr, status: "completed", completedAt: yesterday.toISOString() },
      { ...makeWorkout("lb", 90, "Push Template"), id: "tpl-1", status: "planned" as const, isTemplate: true },
    ];
    root.render(
      React.createElement(TodayView, {
        state: sToday,
        onHyrox: () => {},
        onStartBlank: () => {},
        onQuickCardio: () => {},
        onImport: () => {},
        onCoach: () => {},
        onResume: () => {},
        onStartPlan: () => {},
        onReschedulePlan: () => {},
        onSkipPlan: () => {},
        onHistory: () => {},
        onBodyweightLog: () => {},
        onTrainingCalendar: () => {},
        syncStatus: "idle",
      } as any),
    );
    await until(() => container.querySelector('[data-v157="weekly-summary-card"]'));
    const html = container.innerHTML;
    const quickPos = html.indexOf("Log something else");
    const weeklyPos = html.indexOf('data-v157="weekly-summary-card"');
    const tplPos = html.indexOf("Templates");
    assert.ok(weeklyPos >= 0 && quickPos > weeklyPos && tplPos > quickPos);
    assert.doesNotMatch(container.querySelector('[data-v157="weekly-summary-card"]')?.textContent ?? "", /Last:/);

    // 5. CoachView shows "Include FITLOG format rules" even in "new" mode
    const draft = { ...defaultCoachDraft(today), mode: "new" as const };
    root.render(
      React.createElement(CoachView, {
        state: sToday,
        draft,
        onDraftChange: () => {},
        onClearDraft: () => {},
        onBuild: () => {},
        onImport: () => {},
        onMarkSent: () => {},
      } as any),
    );
    await until(() => container.textContent?.includes("Include FITLOG format rules"));
    assert.match(container.textContent ?? "", /Include FITLOG format rules/);
  } finally {
    root?.unmount();
    dom.window.close();
  }
});
