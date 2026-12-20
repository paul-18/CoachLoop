import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("v156 Phase 3: weeklyProgressSummary, exerciseComparisons, workoutComplianceSummary, and compact continue Coach brief", async () => {
  const { weeklyProgressSummary } = await import("../app/domain/weekly-summary");
  const { exerciseComparisons } = await import("../app/domain/exercise-comparison");
  const { workoutComplianceSummary } = await import("../app/domain/compliance-summary");
  const { buildCoachPrompt } = await import("../app/interchange/coach-export");
  const { defaultCoachDraft, resolveCoachOptionsFromDraft } = await import("../app/domain/coach-draft");
  const { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } = await import("../app/domain/training-types");

  const today = "2026-12-20"; // Sunday
  const state = defaultState();

  // Current week (Mon 2026-12-14 .. Sun 2026-12-20):
  // 1) 2026-12-16: Bench (Barbell 185x5, DB 60x10) + Run 5km
  // 2) 2026-12-18: Bench (Barbell 195x5) + Soccer 60min
  // Prior week (Mon 2026-12-07 .. Sun 2026-12-13):
  // 3) 2026-12-10: Bench (Barbell 180x5) + Run 3km
  const wPrev = {
    ...makeWorkout("lb", 90, "Prior Push"),
    id: "w-prev",
    date: "2026-12-10",
    status: "completed" as const,
    completedAt: "2026-12-10T12:00:00.000Z",
    exercises: [
      {
        ...makeExercise("lb", 90, "Bench Press"),
        sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 180, actualWeight: 180, plannedReps: "5", actualReps: "5", completed: true })],
      },
    ],
    cardio: [{ ...makeCardio("run", "Run"), actualDistanceKm: 3, completed: true }],
  };

  const wCur1 = {
    ...makeWorkout("lb", 90, "Midweek"),
    id: "w-cur1",
    date: "2026-12-16",
    status: "completed" as const,
    completedAt: "2026-12-16T08:00:00.000Z",
    exercises: [
      {
        ...makeExercise("lb", 90, "Bench Press"),
        sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 185, actualWeight: 185, plannedReps: "5", actualReps: "5", completed: true })],
      },
      {
        ...makeExercise("lb", 90, "Bench Press"),
        sets: [makeSet("lb", { loadType: "weighted", weightMode: "per_hand", plannedWeight: 60, actualWeight: 60, plannedReps: "10", actualReps: "10", completed: true })],
      },
    ],
    cardio: [{ ...makeCardio("run", "Run"), actualDistanceKm: 5, completed: true }],
  };

  const wCur2 = {
    ...makeWorkout("lb", 90, "Friday"),
    id: "w-cur2",
    date: "2026-12-18",
    status: "completed" as const,
    completedAt: "2026-12-18T17:00:00.000Z",
    exercises: [
      {
        ...makeExercise("lb", 90, "Bench Press"),
        sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", plannedWeight: 195, actualWeight: 195, plannedReps: "5", actualReps: "5", completed: true })],
      },
    ],
    cardio: [{ ...makeCardio("soccer", "Soccer"), actualDurationMin: 60, completed: true }],
  };

  state.workouts = [wCur2, wCur1, wPrev];

  // Item 2: Weekly summary
  const summary = weeklyProgressSummary(state, today);
  assert.equal(summary.current.start, "2026-12-14");
  assert.equal(summary.current.end, "2026-12-20");
  assert.equal(summary.current.daysTrained, 2);
  assert.equal(summary.current.sessions, 2);
  assert.equal(summary.current.runKm, 5);
  assert.equal(summary.current.strengthSets, 3);
  assert.equal(summary.current.soccerMin, 60);
  assert.equal(summary.deltas.daysTrained, 1);
  assert.equal(summary.deltas.runKm, 2);

  // Item 3: Per-exercise comparison keeps Barbell (total) and Dumbbell (per_hand) strictly separate
  const comps = exerciseComparisons(state, "lb", today);
  const totalBench = comps.find((c) => /bench press/i.test(c.name) && c.family === "weighted:total");
  const dbBench = comps.find((c) => /bench press/i.test(c.name) && c.family === "weighted:per_hand");
  assert.ok(totalBench && dbBench);
  assert.equal(totalBench.previous?.display, "185 lb × 5");
  assert.equal(totalBench.latest.display, "195 lb × 5");
  assert.equal(totalBench.best.display, "195 lb × 5");
  assert.match(totalBench.trendLabel ?? "", /↑ \+18 lb est\. since 2026-12-10/);
  assert.equal(dbBench.previous, null);
  assert.equal(dbBench.latest.display, "60 lb each × 10");

  // Item 4: Compliance summary & two-a-day ordinals
  const plannedAsRx = {
    ...makeWorkout("lb", 90, "Planned Upper"),
    id: "w-rx",
    date: "2026-12-19",
    status: "completed" as const,
    startedFromPlan: true,
    completedAt: "2026-12-19T08:00:00.000Z",
    exercises: [
      {
        ...makeExercise("lb", 90, "Row"),
        sets: [makeSet("lb", { loadType: "weighted", plannedWeight: 135, actualWeight: 135, plannedReps: "8", actualReps: "8", completed: true, completedAsPlanned: true })],
      },
    ],
    cardio: [],
  };
  const secondSameDay = {
    ...makeWorkout("lb", 90, "Evening Run"),
    id: "w-2nd",
    date: "2026-12-19",
    status: "completed" as const,
    startedFromPlan: true,
    completedAt: "2026-12-19T18:00:00.000Z",
    exercises: [
      {
        ...makeExercise("lb", 90, "Core"),
        sets: [
          makeSet("lb", { plannedReps: "10", actualReps: "10", completed: true, completedAsPlanned: true }),
          makeSet("lb", { plannedReps: "10", skipped: true, completed: false }),
        ],
      },
    ],
    cardio: [],
  };
  const c1 = workoutComplianceSummary(plannedAsRx, [plannedAsRx, secondSameDay]);
  const c2 = workoutComplianceSummary(secondSameDay, [plannedAsRx, secondSameDay]);
  assert.equal(c1.badge, "As prescribed");
  assert.equal(c1.sessionOrdinal, "1st session");
  assert.equal(c2.badge, "1/2 sets · 1 skipped");
  assert.equal(c2.sessionOrdinal, "2nd session");

  // Item 5: Compact follow-up Coach brief
  const draft = { ...defaultCoachDraft(today), mode: "continue" as const, includeFitlogRules: false };
  const compact = buildCoachPrompt(state, resolveCoachOptionsFromDraft(draft, state, today), today);
  const fullContinue = buildCoachPrompt(state, resolveCoachOptionsFromDraft({ ...draft, includeFitlogRules: true }, state, today), today);
  assert.ok(compact.length < fullContinue.length - 500);
  assert.doesNotMatch(compact, /OUTPUT FORMAT — mandatory/);
  // New chat mode respects includeFitlogRules too, and defaults to full instructions
  const newChatCompact = buildCoachPrompt(state, resolveCoachOptionsFromDraft({ ...draft, mode: "new", includeFitlogRules: false }, state, today), today);
  assert.doesNotMatch(newChatCompact, /OUTPUT FORMAT — mandatory/);
  const newChat = buildCoachPrompt(state, resolveCoachOptionsFromDraft({ ...draft, mode: "new", includeFitlogRules: true }, state, today), today);
  assert.match(newChat, /OUTPUT FORMAT — mandatory/);
});

test("v156 Phase 3 UI: QuickActivityReview saves in 1 tap and Today renders Mon-Sun 7-dot row", async () => {
  const dom = environment();
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { isSimpleQuickActivityWorkout, QuickActivityReview } = await import("../app/views/quick-activity-review");
    const { TodayView } = await import("../app/views/today-view");
    const { defaultState, localDate, makeCardio, makeWorkout } = await import("../app/domain/training-types");

    const today = localDate();
    const soccer = { ...makeCardio("soccer", "Soccer"), actualDurationMin: 45 };
    const quickWorkout = {
      ...makeWorkout("lb", 90, "Soccer"),
      id: "w-quick-soccer",
      date: today,
      status: "active" as const,
      exercises: [],
      cardio: [soccer],
      blockOrder: [{ type: "activity" as const, id: soccer.id }],
    };

    assert.equal(isSimpleQuickActivityWorkout(quickWorkout, soccer.id), true);
    assert.equal(isSimpleQuickActivityWorkout(quickWorkout, "other-id"), false);

    let finishedWorkout: any = null;
    let openedFull = false;
    const container = document.getElementById("root")!;
    const root = createRoot(container);
    root.render(
      React.createElement(QuickActivityReview, {
        workout: quickWorkout,
        unit: "lb",
        onUpdate: () => {},
        onFinish: async (w: any) => { finishedWorkout = w; return true; },
        onBack: () => {},
        onDiscard: () => {},
        onOpenFullEditor: () => { openedFull = true; },
      }),
    );

    await until(() => [...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Save soccer")));
    const saveBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Save soccer")) as HTMLButtonElement;
    saveBtn.click();
    await until(() => finishedWorkout !== null);
    assert.equal(finishedWorkout.cardio[0].completed, true);

    const fullBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Open full editor")) as HTMLButtonElement;
    fullBtn.click();
    assert.equal(openedFull, true);

    // Bonus: Today Mon-Sun 7-dot row
    const sToday = defaultState();
    sToday.workouts = [{ ...quickWorkout, status: "completed", completedAt: new Date().toISOString() }];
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
    await until(() => container.querySelector('[aria-label="Training days this week"]'));
    assert.equal(container.querySelectorAll('[aria-label="Training days this week"] span').length, 7);

    root.unmount();
  } finally {
    dom.window.close();
  }
});
