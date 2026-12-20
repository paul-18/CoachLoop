import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { environment, until } = require("./helpers/dom-environment.cjs");

test("v158 domain & persistence: compliance, coach-draft includeFitlogRules, fitlog REPEAT diff, bodyweight+added comparison, HYROX final undo, optional legacy arrays, benchmark tombstone, portableBackup %", async () => {
  const { workoutComplianceSummary } = await import("../app/domain/compliance-summary");
  const { defaultCoachDraft, loadCoachDraft, saveCoachDraft } = await import("../app/domain/coach-draft");
  const { workoutToFitlogV3 } = await import("../app/interchange/fitlog");
  const { exerciseComparisons } = await import("../app/domain/exercise-comparison");
  const { updateHyrox, makeHyroxWorkout } = await import("../app/domain/hyrox");
  const { prepareLoadedState } = await import("../app/persistence/migrations");
  const { mergeTrainingStates } = await import("../app/persistence/cloud-sync");
  const { portableBackup } = await import("../app/persistence/portable-backup");
  const { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } = await import("../app/domain/training-types");

  const today = "2026-12-20";

  // 1. Unfinished planned workout is NOT "As prescribed"
  const unfinishedPlanned = {
    ...makeWorkout("lb", 90, "Unfinished Plan"),
    id: "w-unfinished",
    date: today,
    status: "completed" as const,
    startedFromPlan: true,
    completedAt: `${today}T10:00:00.000Z`,
    exercises: [
      {
        ...makeExercise("lb", 90, "Squat"),
        sets: [
          makeSet("lb", { plannedWeight: 225, actualWeight: 225, plannedReps: "5", actualReps: "5", completed: true, completedAsPlanned: true }),
          makeSet("lb", { plannedWeight: 225, plannedReps: "5", completed: false }),
        ],
      },
    ],
    cardio: [],
  };
  const comp = workoutComplianceSummary(unfinishedPlanned, [unfinishedPlanned]);
  assert.notEqual(comp.badge, "As prescribed");
  assert.equal(comp.badge, "1/2 sets");

  // 2. loadCoachDraft preserves includeFitlogRules: false
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
  saveCoachDraft({ ...defaultCoachDraft(today), includeFitlogRules: false }, today, storage);
  const reloadedDraft = loadCoachDraft(today, storage);
  assert.equal(reloadedDraft.includeFitlogRules, false);

  // 3. workoutToFitlogV3 does not collapse modified REPEAT iterations
  const segWorkout = {
    ...makeWorkout("lb", 90, "Modified Intervals"),
    status: "completed" as const,
    exercises: [],
    cardio: [
      {
        ...makeCardio("run", "Run"),
        completed: true,
        segments: [
          { id: "s1", kind: "run" as const, groupId: "g1", iteration: 1, plannedDurationSec: 60, actualDurationSec: 60, plannedDistanceM: null, actualDistanceM: null, status: "completed" as const },
          { id: "s2", kind: "run" as const, groupId: "g1", iteration: 2, plannedDurationSec: 60, actualDurationSec: 90, plannedDistanceM: null, actualDistanceM: null, status: "modified" as const },
        ],
      },
    ],
  };
  const fitlogText = workoutToFitlogV3(segWorkout);
  assert.doesNotMatch(fitlogText, /REPEAT\|2/);
  assert.match(fitlogText, /SEGMENT\|run\|1 min/);
  assert.match(fitlogText, /SEGMENT\|run\|90 sec/);

  // 4. exerciseComparisons ranks bodyweight:added by added weight
  const bwState = defaultState();
  bwState.workouts = [
    {
      ...makeWorkout("lb", 90, "Dips 1"),
      id: "w-d1",
      date: "2026-12-10",
      status: "completed" as const,
      completedAt: "2026-12-10T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Weighted Dips"),
          sets: [makeSet("lb", { loadType: "bodyweight", weightMode: "added", plannedWeight: 10, actualWeight: 10, plannedReps: "8", actualReps: "8", completed: true })],
        },
      ],
      cardio: [],
    },
    {
      ...makeWorkout("lb", 90, "Dips 2"),
      id: "w-d2",
      date: "2026-12-18",
      status: "completed" as const,
      completedAt: "2026-12-18T10:00:00.000Z",
      exercises: [
        {
          ...makeExercise("lb", 90, "Weighted Dips"),
          sets: [makeSet("lb", { loadType: "bodyweight", weightMode: "added", plannedWeight: 45, actualWeight: 45, plannedReps: "5", actualReps: "5", completed: true })],
        },
      ],
      cardio: [],
    },
  ];
  const bwComps = exerciseComparisons(bwState, "lb", today);
  const dips = bwComps.find((c) => /dips/i.test(c.name));
  assert.ok(dips);
  assert.equal(dips.best.display, "BW + 45 lb × 5");
  assert.match(dips.trendLabel ?? "", /lb est\. since/);

  // 5. Undoing final HYROX split on unpaused session keeps paused === false
  let hyrox = makeHyroxWorkout("men_open");
  const t0 = 1_700_000_000_000;
  hyrox = updateHyrox(hyrox, "start", t0);
  for (let i = 0; i < hyrox.hyrox!.segments.length; i += 1) {
    hyrox = updateHyrox(hyrox, "complete", t0 + (i + 1) * 10_000);
  }
  assert.equal(hyrox.hyrox!.runningSince, null);
  assert.equal(hyrox.hyrox!.paused, false);
  const afterUndo = updateHyrox(hyrox, "undo", t0 + 200_000);
  assert.equal(afterUndo.hyrox!.paused, true);

  // 6. prepareLoadedState handles legacy states with omitted optional arrays
  const legacyRaw = {
    version: 1,
    settings: { defaultUnit: "lb", defaultRestSec: 90 },
    workouts: [
      {
        id: "w-legacy",
        name: "Legacy Run",
        date: "2026-12-01",
        timezone: "UTC",
        createdAt: "2026-12-01T10:00:00.000Z",
        startedAt: "2026-12-01T10:00:00.000Z",
        completedAt: "2026-12-01T10:30:00.000Z",
        status: "completed",
        source: "manual",
        notes: "",
        coachNotes: "",
        sessionRpe: "",
      },
    ],
    goals: [],
    coachProfile: "",
    bodyweightEntries: [],
    deletedWorkoutIds: [],
    activeWorkoutId: null,
  };
  const loaded = prepareLoadedState(legacyRaw);
  assert.equal(loaded.workouts[0]!.exercises.length, 0);
  assert.equal(loaded.workouts[0]!.cardio.length, 0);

  // 7. Deleted benchmark attempt does not resurrect from older legacy backup
  const localBenchState = defaultState();
  localBenchState.benchmarks = [
    {
      id: "bm-1",
      name: "5K Run",
      protocol: "",
      result: "",
      testedOn: null,
      attempts: [],
      deletedAttemptIds: ["att-1"],
      retestDays: null,
      updatedAt: "2026-12-19T12:00:00.000Z",
    },
  ];
  const olderRemoteState = defaultState();
  olderRemoteState.benchmarks = [
    {
      id: "bm-1",
      name: "5K Run",
      protocol: "",
      result: "20:00",
      testedOn: "2026-12-01",
      retestDays: null,
      updatedAt: "2026-12-01T12:00:00.000Z",
    },
  ];
  const merged = mergeTrainingStates(localBenchState, olderRemoteState);
  assert.equal(merged.benchmarks?.[0]?.result, "");
  assert.equal(merged.benchmarks?.[0]?.attempts?.length ?? 0, 0);

  // 8. portableBackup preserves literal % in conflict IDs without URIError
  const canon = defaultState();
  const workoutPct = { ...makeWorkout("lb", 90, "Pct"), id: "w%20id", updatedAt: "2026-12-01T10:00:00.000Z" };
  canon.workouts = [workoutPct];
  canon.pendingConflicts = [
    {
      id: "c1",
      recordId: "w%20id",
      fieldPath: `/workouts/${encodeURIComponent("w%20id")}/name`,
      base: "A",
      remoteValue: "A",
      raisingDeviceId: "dev-2",
      raisingDeviceValue: "B",
      createdAt: "2026-12-01T10:00:00.000Z",
    },
  ];
  const exportedPortable = portableBackup(canon, canon);
  assert.notEqual(exportedPortable.workouts[0]!.updatedAt, "2026-12-01T10:00:00.000Z");
});

test("v158 UI: QuickActivityReview removes page-stack, CoachView slider, HistoryView demo-exit sessionStorage, ProgressView calendarRequest", async () => {
  const dom = environment();
  let root: { unmount: () => void; render: (node: any) => void } | null = null;
  try {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { QuickActivityReview } = await import("../app/views/quick-activity-review");
    const { CoachView } = await import("../app/views/coach-view");
    const { HistoryView } = await import("../app/views/history-view");
    const { ProgressView } = await import("../app/views/progress-view");
    const { defaultState, localDate, makeCardio, makeWorkout } = await import("../app/domain/training-types");

    const today = localDate();
    const run = makeCardio("run", "Run");
    const quickWorkout = {
      ...makeWorkout("lb", 90, "Run"),
      id: "w-run",
      date: today,
      status: "active" as const,
      exercises: [],
      cardio: [run],
      blockOrder: [{ type: "activity" as const, id: run.id }],
    };

    const container = document.getElementById("root")!;
    root = createRoot(container);

    // 1. QuickActivityReview uses .workout-main WITHOUT .page-stack
    root.render(
      React.createElement(QuickActivityReview, {
        workout: quickWorkout,
        unit: "lb",
        onUpdate: () => {},
        onFinish: async () => true,
        onBack: () => {},
        onOpenFullEditor: () => {},
      }),
    );
    await until(() => container.querySelector(".workout-shell .workout-main"));
    assert.equal(container.querySelector(".workout-main")?.classList.contains("page-stack"), false);

    // 2. CoachView renders single-row range slider
    const s = defaultState();
    root.render(
      React.createElement(CoachView, {
        state: s,
        onBuild: () => {},
        onImport: () => {},
      }),
    );
    await until(() => container.querySelector('input[type="range"]'));
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    assert.equal(slider.min, "1");
    assert.equal(slider.max, "10");

    // 3. HistoryView demoActive true -> false preserves pre-demo sessionStorage
    sessionStorage.setItem("coach-loop-history-view", JSON.stringify({ search: "Bench", filter: "completed", expanded: null, page: 0 }));
    root.render(
      React.createElement(HistoryView, {
        state: s,
        demoActive: true,
        onEdit: () => {},
        onRepeat: () => {},
        onReplan: () => {},
        onSaveTemplate: () => {},
        onDelete: () => {},
      }),
    );
    await until(() => container.textContent?.includes("History"));
    root.render(
      React.createElement(HistoryView, {
        state: s,
        demoActive: false,
        onEdit: () => {},
        onRepeat: () => {},
        onReplan: () => {},
        onSaveTemplate: () => {},
        onDelete: () => {},
      }),
    );
    await until(() => {
      const saved = JSON.parse(sessionStorage.getItem("coach-loop-history-view") ?? "{}");
      return saved.search === "Bench";
    });

    // 4. ProgressView calendarRequest calls onCalendarOpened even on calendar tab
    let calendarOpenedCount = 0;
    root.render(
      React.createElement(ProgressView, {
        state: s,
        initialTab: "calendar",
        calendarRequest: 1,
        onCalendarOpened: () => { calendarOpenedCount += 1; },
        onUpdateSettings: () => {},
        onSaveWaist: () => {},
        onLogBodyweight: () => {},
        onChangeActivityType: () => {},
      }),
    );
    await until(() => calendarOpenedCount === 1);
    assert.equal(calendarOpenedCount, 1);
  } finally {
    root?.unmount();
    dom.window.close();
  }
});
