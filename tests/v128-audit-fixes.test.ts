import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultState,
  localDate,
  makeCardio,
  makeSet,
  makeWorkout,
} from "../app/domain/training-types";
import {
  hasCompletedActivityWork,
  hasSessionWork,
  markTypedActivitiesComplete,
} from "../app/domain/completion";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { finishWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { activityBreakdownForLastDays } from "../app/domain/training-coverage";
import { weeklyCards } from "../app/domain/weekly-cards";
import { trainingWeekStreak } from "../app/domain/training-streak";
import { trainingCsvRows } from "../app/interchange/training-csv";
import { parseFitlogWithRecovery, suggestFitlogFix } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { mergeConcurrentState } from "../app/persistence/field-conflicts";
import { MAX_BACKUP_BYTES } from "../app/persistence/backup-tools";
import { createUpdateCoordinator } from "../app/pwa/update-coordinator";

test("v128 M3/M11: rest-only segments and warmup-only workouts cannot finish live", () => {
  const wRest = makeWorkout("lb", 90, "Rest only");
  wRest.exercises = [];
  const run = makeCardio("run", "Intervals");
  run.segments = [
    { id: "s1", kind: "run", plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" },
    { id: "s2", kind: "rest", plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "completed" },
  ];
  wRest.cardio = [run];
  assert.equal(hasCompletedActivityWork(run), false);
  assert.equal(hasSessionWork(wRest), false);

  const wWarmup = makeWorkout("lb", 90, "Warmup only");
  wWarmup.cardio = [];
  wWarmup.exercises[0].sets = [makeSet("lb", { completed: true, warmup: true, actualReps: "10", actualWeight: 45 })];
  assert.equal(hasSessionWork(wWarmup), false);
});

test("v128 M9: markTypedActivitiesComplete retains planned summary duration/distance when unrecorded", () => {
  const w = makeWorkout("lb", 90, "Summary run");
  w.exercises = [];
  const run = { ...makeCardio("run", "Easy run"), plannedDurationMin: 35, plannedDistanceKm: 6, actualDurationMin: null, actualDistanceKm: null };
  w.cardio = [run];
  const marked = markTypedActivitiesComplete(w, [run.id]);
  assert.equal(marked.cardio[0].completed, true);
  assert.equal(marked.cardio[0].actualDurationMin, 35);
  assert.equal(marked.cardio[0].actualDistanceKm, 6);
});

test("v128 M4/M5/M24: nested tombstones filter full set before compaction, aliases merge by LWW without unsafe keys, and recurring conflicts refresh", () => {
  const local = defaultState();
  const remote = defaultState();

  const wLocal = makeWorkout("lb", 90, "Shared");
  const wRemote = structuredClone(wLocal);
  const oldDeletedSet = makeSet("lb", { id: "deleted-old-set", completed: true, actualReps: "5" });
  wRemote.exercises[0].sets = [oldDeletedSet];
  wLocal.exercises[0].deletedSetIds = ["deleted-old-set", ...Array.from({ length: 10_005 }, (_, i) => `recent-set-${i}`)];

  local.exerciseAliases = { "bench": "Flat Bench" };
  local.exerciseAliasesUpdatedAt = "2026-11-28T10:00:00.000Z";
  const remoteAliases = JSON.parse('{"bench":"Pause Bench","__proto__":{"polluted":true},"constructor":"bad"}');
  remote.exerciseAliases = remoteAliases;
  remote.exerciseAliasesUpdatedAt = "2026-11-29T10:00:00.000Z";

  local.workouts = [wLocal];
  remote.workouts = [wRemote];
  const merged = mergeTrainingStates(local, remote);
  assert.equal(merged.workouts[0].exercises[0].sets.some((s) => s.id === "deleted-old-set"), false);
  assert.equal(merged.workouts[0].exercises[0].deletedSetIds?.length, 10_000);
  assert.equal(merged.exerciseAliases.bench, "Pause Bench");
  assert.equal(Object.hasOwn(merged.exerciseAliases, "constructor"), false);
  assert.equal(Object.hasOwn(merged.exerciseAliases, "__proto__"), false);

  const base = defaultState();
  base.goals = ["Base goal"];
  const localConflict = structuredClone(base);
  localConflict.goals = ["Local v1"];
  const remoteConflict = structuredClone(base);
  remoteConflict.goals = ["Remote v1"];
  const firstPass = mergeConcurrentState(base, localConflict, remoteConflict, "device-1");
  assert.equal(firstPass.raised.length, 1);

  const localConflict2 = structuredClone(firstPass.state);
  localConflict2.goals = ["Local v2"];
  const remoteConflict2 = structuredClone(firstPass.state);
  remoteConflict2.goals = ["Remote v2"];
  const secondPass = mergeConcurrentState(base, localConflict2, remoteConflict2, "device-1");
  assert.equal(secondPass.state.pendingConflicts?.length, 1);
  assert.deepEqual(secondPass.state.pendingConflicts?.[0].remoteValue, ["Remote v2"]);
  assert.deepEqual(secondPass.state.pendingConflicts?.[0].raisingDeviceValue, ["Local v2"]);
});

test("v128 M26/M27: finishWorkoutState rejects planned/skipped, startWorkoutState can preserve date, and active templates keep prescriptions", () => {
  const state = defaultState();
  const planned = { ...makeWorkout("lb", 90, "Plan"), status: "planned" as const, date: "2026-11-20" };
  state.workouts = [planned];
  assert.throws(() => finishWorkoutState(state, planned), /Only an active or completed/);

  const startedPreserved = startWorkoutState(state, planned, "2026-11-29T12:00:00.000Z", "2026-11-29", "UTC", { preserveDate: true });
  assert.equal(startedPreserved.workouts[0].date, "2026-11-20");

  const active = { ...makeWorkout("lb", 90, "Active lifting"), status: "active" as const };
  active.exercises[0].sets[0].plannedWeight = 135;
  active.exercises[0].sets[0].plannedReps = "8";
  active.exercises[0].sets[0].actualWeight = 999;
  active.exercises[0].sets[0].actualReps = "2";
  active.exercises[0].sets[0].completed = false;

  const rep = repeatWorkoutDraft(active);
  assert.equal(rep.exercises[0].sets[0].plannedWeight, 135);
  assert.equal(rep.exercises[0].sets[0].plannedReps, "8");

  const tpl = templateWorkoutDraft(active);
  assert.equal(tpl.isTemplate, true);
  assert.equal(tpl.exercises[0].sets[0].plannedWeight, 135);

  const hyrox = { ...makeHyroxWorkout("men_open", undefined, "Home Gym"), name: "My Custom HYROX" };
  const hyroxRep = repeatWorkoutDraft(hyrox);
  assert.equal(hyroxRep.name, "My Custom HYROX");
});

test("v128 M6/M7/M8: CSV includes HYROX rows, FITLOG fix hints match accurately, and recovery previews malformed FITLOG", () => {
  const state = defaultState();
  const hyrox = makeHyroxWorkout("men_open", undefined, "Main Gym");
  hyrox.status = "completed";
  hyrox.completedAt = "2026-11-29T12:00:00.000Z";
  hyrox.date = localDate();
  hyrox.hyrox!.segments = hyrox.hyrox!.segments.map((s, i) => ({ ...s, splitMs: 120_000 + i * 1000 }));
  state.workouts = [hyrox];

  const rows = trainingCsvRows(state);
  const header = rows[0];
  const divCol = header.indexOf("hyrox_division");
  const totalCol = header.indexOf("hyrox_total_time");
  assert.ok(divCol >= 25);
  assert.ok(totalCol >= 26);
  const hyroxRow = rows.find((r) => r[header.indexOf("type")] === "hyrox");
  assert.ok(hyroxRow);
  assert.equal(hyroxRow![divCol], "Men Open");
  assert.ok(hyroxRow![totalCol].includes(":"));

  const effortHint = suggestFitlogFix("Line 4: EFFORT lines cannot be combined with MODE|segments; use MODE|summary or omit MODE.");
  assert.ok(effortHint?.includes("EFFORT"));
  assert.equal(suggestFitlogFix("Line 5: RPE values must be from 1 to 10.")?.includes("RPE"), true);

  const recovered = parseFitlogWithRecovery(
    "[FITLOG:3]\nWORKOUT|Upper Mix|2026-11-28\nEXERCISE|Barbell Bench Press\nSET|5|185 lb total|RPE 8\nSET|0|185 lb total|RPE 8\n[/FITLOG]",
  );
  assert.equal(recovered.exercises.length, 1);
  assert.equal(recovered.exercises[0].sets.length, 1);
  assert.ok(recovered.importWarnings?.some((w) => w === "Barbell Bench Press: 1 set was left out. Line 5 says “SET|0|185 lb total|RPE 8”."));
});

test("v128 M12/M13 & streak cap: HYROX stations stay isolated, all 15 card types deduplicate by workout, and streak caps at 5/5", () => {
  const today = localDate();
  const state = defaultState();
  state.settings.weeklyCards = ["strength", "run", "circuit", "swim"];

  const hyrox = makeHyroxWorkout("men_open");
  hyrox.status = "completed";
  hyrox.completedAt = new Date().toISOString();
  hyrox.date = today;
  hyrox.hyrox!.segments = hyrox.hyrox!.segments.map((s) => ({ ...s, splitMs: 180_000 }));
  hyrox.cardio = hyrox.cardio.map((c) => ({ ...c, completed: true, actualDurationMin: 3, actualDistanceKm: 1 }));

  const swimW = makeWorkout("lb", 90, "Pool day");
  swimW.status = "completed";
  swimW.date = today;
  swimW.exercises = [];
  swimW.cardio = [
    { ...makeCardio("swim", "Warmup swim"), completed: true, actualDurationMin: 15, actualDistanceKm: 0.5 },
    { ...makeCardio("swim", "Main swim"), completed: true, actualDurationMin: 25, actualDistanceKm: 1.5 },
  ];

  state.workouts = [hyrox, swimW];
  const breakdown = activityBreakdownForLastDays(state, "lb", 7, today);
  // Since v234 the running inside HYROX counts, as one session; its stations are still not circuits.
  assert.equal(breakdown.runs.sessions, 1);
  assert.equal(breakdown.runs.distanceKm, 8);
  assert.equal(breakdown.circuits.sessions, 0);

  const cards = weeklyCards(state);
  const swimCard = cards.find((c) => c.id === "swim")!;
  assert.ok(swimCard.detail.startsWith("1 session"), "two swim entries in one workout count as 1 session");
  assert.equal(cards.some((c) => c.id === "hyrox"), false, "explicit weeklyCards selection without hyrox is respected");
  const defaultCards = weeklyCards({ ...state, settings: { ...state.settings, weeklyCards: undefined } });
  assert.equal(defaultCards.some((c) => c.id === "hyrox"), false, "default weeklyCards does not force-append hyrox");
  const explicitHyroxCards = weeklyCards({ ...state, settings: { ...state.settings, weeklyCards: ["strength", "hyrox"] } });
  const hyroxCard = explicitHyroxCards.find((c) => c.id === "hyrox");
  assert.ok(hyroxCard && !hyroxCard.empty, "HYROX card is shown when explicitly enabled in weeklyCards");

  // 7 days trained in current week should display 5/5 days (capped at targetDays)
  const mondayDate = new Date(`${today}T12:00:00Z`);
  mondayDate.setUTCDate(mondayDate.getUTCDate() - ((mondayDate.getUTCDay() + 6) % 7));
  const fullWeekState = defaultState();
  fullWeekState.workouts = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mondayDate);
    d.setUTCDate(mondayDate.getUTCDate() + i);
    const w = makeWorkout("lb", 90, `Day ${i + 1}`);
    w.status = "completed";
    w.date = d.toISOString().slice(0, 10);
    w.exercises[0].sets = [makeSet("lb", { completed: true, actualReps: "5", actualWeight: 100 })];
    return w;
  });
  const endOfWeek = new Date(mondayDate);
  endOfWeek.setUTCDate(mondayDate.getUTCDate() + 6);
  const streak = trainingWeekStreak(fullWeekState, endOfWeek.toISOString().slice(0, 10));
  assert.equal(streak.daysThisWeek, 5);
  assert.equal(streak.weeks, 1);
});

test("v128 M16 & worker guard: update coordinator recovers when safe() unblocks after timeout and MAX_BACKUP_BYTES is enforced", async () => {
  let controller: ServiceWorker | null = null;
  let safe = true;
  let reloaded = 0;
  const workerEvents = new EventTarget();
  const pageEvents = new EventTarget();
  const waitingWorker = {
    postMessage() {
      controller = waitingWorker;
      safe = false;
    },
  } as unknown as ServiceWorker;
  const coordinator = createUpdateCoordinator({
    workerEvents,
    pageEvents,
    waiting: () => (controller ? null : waitingWorker),
    controller: () => controller,
    visible: () => true,
    reload: () => { reloaded += 1; },
  }, 20);

  const pending = coordinator.apply(async () => {}, () => safe);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(coordinator.hasPending(), true);
  assert.equal(reloaded, 0);

  safe = true;
  await pending;
  assert.equal(reloaded, 1);
  coordinator.dispose();

  assert.equal(MAX_BACKUP_BYTES, 50 * 1024 * 1024);
});
