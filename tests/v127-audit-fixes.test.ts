import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB, IDBKeyRange, IDBObjectStore } from "fake-indexeddb";
import {
  defaultState,
  localDate,
  makeCardio,
  makeSet,
  makeWorkout,
} from "../app/domain/training-types";
import { performedActivityMeasure } from "../app/domain/completion";
import { weeklyCards } from "../app/domain/weekly-cards";
import { workoutPersonalRecords } from "../app/domain/personal-records";
import { activityBreakdownForLastDays, coverageTarget } from "../app/domain/training-coverage";
import { exerciseKey } from "../app/domain/exercise-identity";
import { parseFitlog, suggestFitlogFix } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { backupChanges, parseBackupReview } from "../app/persistence/backup-tools";
import { validatedState, validateSyncedState } from "../app/persistence/training-validation";
import {
  clearQueuedState,
  listSnapshots,
  loadTrainingState,
  resetTrainingData,
  saveSnapshot,
  saveValidatedState,
} from "../app/persistence/training-storage";
import { createUpdateCoordinator } from "../app/pwa/update-coordinator";

Object.assign(globalThis, { indexedDB, IDBKeyRange });

test("v127: summary activities never trigger false distanceIncomplete while circuits keep time not recorded", () => {
  const summaryCircuit = { ...makeCardio("circuit", "Circuit"), completed: true, actualDurationMin: null };
  assert.deepEqual(performedActivityMeasure(summaryCircuit), {
    minutes: null,
    distanceKm: null,
    minutesIncomplete: false,
    distanceIncomplete: false,
  });

  const timeOnlyRun = { ...makeCardio("run", "Easy run"), completed: true, actualDurationMin: 25, plannedDistanceKm: null, actualDistanceKm: null };
  assert.equal(performedActivityMeasure(timeOnlyRun).distanceIncomplete, false);

  const forceSummary = { ...makeCardio("force", "Sled"), completed: true, actualDurationMin: 15, plannedDistanceKm: null, actualDistanceKm: null };
  assert.equal(performedActivityMeasure(forceSummary).distanceIncomplete, false);

  const state = defaultState();
  state.settings.weeklyCards = ["circuit", "run"];
  const workout = makeWorkout("lb", 90);
  workout.status = "completed";
  workout.exercises = [];
  workout.cardio = [summaryCircuit, timeOnlyRun];
  state.workouts = [workout];

  const cards = weeklyCards(state);
  const circuitCard = cards.find((c) => c.id === "circuit")!;
  assert.ok(circuitCard.detail.includes("time not recorded"));
  assert.ok(!circuitCard.detail.includes("0 min"));
});

test("v127: Rep PR requires prior completed work at or below the current load", () => {
  const prior = makeWorkout("lb", 120, "Prior");
  prior.status = "completed";
  prior.date = "2026-10-01";
  prior.completedAt = "2026-10-01T12:00:00.000Z";
  prior.exercises[0].name = "Barbell Bench Press";
  prior.exercises[0].sets = [makeSet("lb", { id: "p-set", loadType: "weighted", completed: true, actualWeight: 200, actualReps: "12" })];

  const currentLowerUnmatched = makeWorkout("lb", 120, "Current Lower");
  currentLowerUnmatched.status = "completed";
  currentLowerUnmatched.date = "2026-10-08";
  currentLowerUnmatched.completedAt = "2026-10-08T12:00:00.000Z";
  currentLowerUnmatched.exercises[0].name = "Barbell Bench Press";
  currentLowerUnmatched.exercises[0].sets = [makeSet("lb", { id: "cur-1", loadType: "weighted", completed: true, actualWeight: 185, actualReps: "15" })];

  const state = defaultState();
  state.workouts = [prior, currentLowerUnmatched];
  const prs = workoutPersonalRecords(state, currentLowerUnmatched);
  assert.equal(prs.get("cur-1"), undefined, "185 lb with only a 200 lb prior must not award Rep PR");

  const currentBeatSameWeight = makeWorkout("lb", 120, "Beat at 200");
  currentBeatSameWeight.status = "completed";
  currentBeatSameWeight.date = "2026-10-15";
  currentBeatSameWeight.completedAt = "2026-10-15T12:00:00.000Z";
  currentBeatSameWeight.exercises[0].name = "Barbell Bench Press";
  currentBeatSameWeight.exercises[0].sets = [makeSet("lb", { id: "cur-2", loadType: "weighted", completed: true, actualWeight: 200, actualReps: "13" })];
  state.workouts = [prior, currentBeatSameWeight];
  const prsBeat = workoutPersonalRecords(state, currentBeatSameWeight);
  assert.ok(prsBeat.get("cur-2"), "beating reps at >= prior weight earns a PR");
});

test("v127: coverage handles Unicode keys, plural curl/calf exercises, and deduplicates activity sessions per workout", () => {
  assert.equal(exerciseKey("Développé Couché"), "developpe couche");
  const state = defaultState();
  assert.deepEqual(coverageTarget(state, "Seated Leg Curls")?.primary, ["Hamstrings"]);
  assert.deepEqual(coverageTarget(state, "Nordic Curls")?.primary, ["Hamstrings"]);
  assert.deepEqual(coverageTarget(state, "Standing Calf Raises")?.primary, ["Calves"]);

  const today = localDate();
  const multiRunWorkout = makeWorkout("lb", 60, "Double track intervals");
  multiRunWorkout.status = "completed";
  multiRunWorkout.date = today;
  multiRunWorkout.exercises = [];
  multiRunWorkout.cardio = [
    { ...makeCardio("run", "Warmup run"), completed: true, actualDurationMin: 10, actualDistanceKm: 2 },
    { ...makeCardio("run", "Track work"), completed: true, actualDurationMin: 20, actualDistanceKm: 4 },
  ];
  state.workouts = [multiRunWorkout];
  const breakdown = activityBreakdownForLastDays(state, "lb", 7, today);
  assert.equal(breakdown.runs.sessions, 1, "two run entries in one workout count as one run session");
  assert.equal(breakdown.runs.minutes, 30);
  assert.equal(breakdown.runs.distanceKm, 6);
});

test("v127: FITLOG v3 supports SUPERSET, rejects unclosed tags, RPE < 1, and hybrid MODE|segments+EFFORT", () => {
  const supersetParsed = parseFitlog(
    `[FITLOG:3]\nWORKOUT|Upper A|2026-11-20\nEXERCISE|Barbell Bench Press\nSUPERSET|A\nSET|8|135 lb total|RPE 8\nEXERCISE|Barbell Row\nSUPERSET|A\nSET|8|135 lb total|RPE 8\n[/FITLOG]`,
  );
  assert.equal(supersetParsed.exercises[0].supersetId, supersetParsed.exercises[1].supersetId);
  assert.ok(supersetParsed.exercises[0].supersetId);

  assert.throws(
    () => parseFitlog("[FITLOG:3]\nWORKOUT|Cut|2026-11-20\nEXERCISE|Squat\nSET|5|135 lb total|RPE 7"),
    /missing closing \[\/FITLOG\]/,
  );
  assert.equal(suggestFitlogFix("missing closing [/FITLOG]"), "Add [/FITLOG] on its own last line — the reply may have been cut off.");

  assert.throws(
    () => parseFitlog("[FITLOG:3]\nWORKOUT|Bad RPE|2026-11-20\nEXERCISE|Squat\nSET|5|135 lb total|RPE 0\n[/FITLOG]"),
    /SET effort/,
  );

  assert.throws(
    () => parseFitlog("[FITLOG:3]\nWORKOUT|Hybrid|2026-11-20\nCARDIO|Sled\nTYPE|force\nMODE|segments\nEFFORT|20 m|90 lb|30 sec\nSEGMENT|other|5 min|\n[/FITLOG]"),
    /EFFORT lines cannot be combined with MODE\|segments/,
  );
});

test("v127: cloud-sync filters full tombstone set before compaction, merges measurements by ID then date, and blocks prototype keys", () => {
  const local = defaultState();
  const remote = defaultState();
  const wDeleted = makeWorkout("lb", 90, "Deleted elsewhere");
  remote.deletedWorkoutIds = Array.from({ length: 500 }, (_, i) => `recent-${i}`);
  local.deletedWorkoutIds = [wDeleted.id, ...Array.from({ length: 100 }, (_, i) => `older-${i}`)];
  remote.workouts = [wDeleted];

  local.bodyweightEntries = [{ id: "bw-1", date: "2026-11-01", weight: 180, unit: "lb", updatedAt: "2026-11-01T10:00:00.000Z" }];
  remote.bodyweightEntries = [{ id: "bw-1", date: "2026-11-02", weight: 182, unit: "lb", updatedAt: "2026-11-02T10:00:00.000Z" }];

  const maliciousOverrides = JSON.parse('{"__proto__":{"primary":["Chest"]},"constructor":{"primary":["Chest"]},"Bench Press":{"primary":["Chest"],"updatedAt":"2026-11-02T10:00:00.000Z"}}');
  remote.exerciseMuscleOverrides = maliciousOverrides;

  const merged = mergeTrainingStates(local, remote);
  assert.equal(merged.workouts.some((w) => w.id === wDeleted.id), false, "workout tombstone beyond compacted tail still deletes workout");
  assert.equal(merged.bodyweightEntries.length, 1);
  assert.equal(merged.bodyweightEntries[0].weight, 182);
  assert.equal(Object.hasOwn(merged.exerciseMuscleOverrides, "constructor"), false);
  assert.equal(Object.hasOwn(merged.exerciseMuscleOverrides, "__proto__"), false);
});

test("v127: backup-tools compares dotted releases numerically and tracks loadIncrements changes", () => {
  const base = defaultState();
  const reviewFutureDotted = parseBackupReview(JSON.stringify({ ...base, writtenByRelease: "v127.10" }));
  assert.ok(reviewFutureDotted.newerReleaseWarning?.includes("v127.10"));

  const withIncrement = structuredClone(base);
  withIncrement.loadIncrements = { "bench::lb::total": { value: 5, updatedAt: "2026-11-28T00:00:00.000Z" } };
  const diff = backupChanges(base, withIncrement);
  assert.ok(diff.sections.includes("loadIncrements"));
});

test("v127: validation rejects excessive waist/increment values, completed+skipped activities, and deep objects", () => {
  const highWaist = defaultState();
  highWaist.waistEntries = [{ id: "w1", date: "2026-11-01", cm: 501, updatedAt: "2026-11-01T00:00:00.000Z" }];
  assert.throws(() => validateSyncedState(highWaist));

  const highIncrement = defaultState();
  highIncrement.loadIncrements = { k: { value: 1001, updatedAt: "2026-11-01T00:00:00.000Z" } };
  assert.throws(() => validateSyncedState(highIncrement));

  const badActivityState = defaultState();
  const w = makeWorkout("lb", 60);
  w.cardio = [{ ...makeCardio("run"), completed: true, skipped: true }];
  w.blockOrder.push({ type: "activity", id: w.cardio[0].id });
  badActivityState.workouts = [w];
  assert.throws(() => validateSyncedState(badActivityState), /cannot be completed and skipped/);

  let deep: Record<string, unknown> = { leaf: true };
  for (let i = 0; i < 70; i += 1) deep = { nested: deep };
  const deepState = { ...defaultState(), extra: deep };
  assert.throws(() => validatedState(deepState), /depth exceeded/);
});

test("v127: storage clearQueuedState drops pending candidate and QuotaExceededError prunes routine snapshots", async () => {
  await resetTrainingData(validatedState(defaultState()));
  const base = validatedState(defaultState());
  await saveSnapshot(base, "workout-complete");
  await saveSnapshot(base, "before-restore");

  const next = validatedState({ ...base, goals: ["Quota recovered goal"] });
  const put = IDBObjectStore.prototype.put;
  let failedOnce = false;
  IDBObjectStore.prototype.put = function (value, key) {
    if (key === "training-state" && !failedOnce) {
      failedOnce = true;
      throw new DOMException("Simulated quota", "QuotaExceededError");
    }
    return put.call(this, value, key);
  };
  try {
    await saveValidatedState(next);
  } finally {
    IDBObjectStore.prototype.put = put;
  }

  const stored = await loadTrainingState();
  assert.deepEqual(stored?.goals, ["Quota recovered goal"]);
  const snaps = await listSnapshots();
  assert.equal(snaps.some((s) => s.reason === "workout-complete"), false, "routine snapshot pruned on quota");
  assert.equal(snaps.some((s) => s.reason === "before-restore"), true, "before-restore checkpoint retained");

  clearQueuedState();
});

test("v127: update coordinator preserves intent across timeout once worker is already controller", async () => {
  let controller: ServiceWorker | null = null;
  let visible = false;
  let reloaded = 0;
  const workerEvents = new EventTarget();
  const pageEvents = new EventTarget();
  const waitingWorker = {
    postMessage() {
      controller = waitingWorker;
    },
  } as unknown as ServiceWorker;
  const coordinator = createUpdateCoordinator({
    workerEvents,
    pageEvents,
    waiting: () => controller ? null : waitingWorker,
    controller: () => controller,
    visible: () => visible,
    reload: () => { reloaded += 1; },
  }, 20);

  const pending = coordinator.apply(async () => {}, () => true);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(coordinator.hasPending(), true, "intent preserved because worker already controls the page");
  assert.equal(reloaded, 0);

  visible = true;
  pageEvents.dispatchEvent(new Event("visibilitychange"));
  await pending;
  assert.equal(reloaded, 1);
  coordinator.dispose();
});
