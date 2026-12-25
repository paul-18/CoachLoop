import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { isEmptyLog } from "../app/domain/backup-reminder";
import { carriedSet, withCarried } from "../app/domain/carry-sets";
import { completedSetValues } from "../app/domain/completion";
import { isUntouchedWorkout } from "../app/domain/copy-sets";
import { effortStep, effortStepForRir, EFFORT_SCALE } from "../app/domain/effort-scale";
import { isUntouchedActivity } from "../app/domain/workout-transitions";
import { clockMinutes, clockParts, lastPace, readTimeText } from "../app/views/activity-numbers";
import { cardioPaces } from "../app/views/progress-overview";
import { dayDistance, scheduleRows } from "../app/domain/schedule-rows";
import { buttonOrder, hiddenButtons, pinnedButtons, withHidden, withPinned, withPinToggled } from "../app/domain/quick-log-order";
import { musclesLine } from "../app/views/muscle-mapping-settings";
import { prepareLoadedState } from "../app/persistence/migrations";
import { isCrossfit, wodOf } from "../app/domain/crossfit";
import { FITLOG_V3_INSTRUCTIONS, FITLOG_V3_REMINDER, fitlogRequest, isPlainPlan, parseFitlog, suggestFitlogFix, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { isSimpleQuickActivityWorkout } from "../app/views/quick-activity-review";
import { loggedNameFor } from "../app/domain/exercise-suggestions";
import type { CatalogExercise } from "../app/domain/exercise-catalog";
import { defaultState, makeBlankWorkout, makeSet, makeWorkout, uid } from "../app/domain/training-types";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("v201: a weight typed once shows in the next sets and a tick uses it", () => {
  const sets = [makeSet("lb", { plannedReps: "", actualWeight: 20, actualReps: "12", loadType: "weighted", weightMode: "per_hand", completed: true }), makeSet("lb", { plannedReps: "" }), makeSet("lb", { plannedReps: "" })];
  assert.deepEqual(carriedSet(sets, sets[1]!.id), { weight: 20, reps: "12", loadType: "weighted", weightMode: "per_hand" });
  assert.equal(carriedSet(sets, sets[2]!.id).weight, 20);
  const done = withCarried(sets[1]!, carriedSet(sets, sets[1]!.id));
  assert.deepEqual({ ...completedSetValues(done) }, { completedAsPlanned: false, actualReps: "12", actualWeight: 20 });
  assert.equal(done.weightMode, "per_hand");
});

test("v201: a guess never replaces a plan, a typed number, a drop set or a warm-up", () => {
  const first = makeSet("lb", { plannedReps: "", actualWeight: 100, actualReps: "5" });
  const planned = makeSet("lb", { plannedReps: "8", plannedWeight: 90 });
  const drop = makeSet("lb", { plannedReps: "", dropSet: true });
  const kilos = makeSet("kg", { plannedReps: "" });
  const warm = makeSet("lb", { plannedReps: "", warmup: true });
  const typed = makeSet("lb", { plannedReps: "", actualWeight: 0, actualReps: "3" });
  const sets = [first, planned, drop, kilos, warm, typed];
  assert.deepEqual(carriedSet(sets, planned.id), { weight: null, reps: "" });
  assert.equal(withCarried(planned, { weight: 100, reps: "5" }).actualWeight, null);
  assert.deepEqual(carriedSet(sets, drop.id), { weight: null, reps: "" });
  assert.equal(carriedSet(sets, kilos.id).weight, null, "never pounds shown as kilos");
  assert.deepEqual(carriedSet(sets, warm.id), { weight: null, reps: "" });
  assert.deepEqual(carriedSet(sets, typed.id), { weight: null, reps: "" });
});

test("v201: only a truly empty workout asks what you do first", () => {
  const blank = makeBlankWorkout("lb", 90);
  assert.equal(isUntouchedWorkout(blank), true);
  assert.equal(isUntouchedWorkout({ ...blank, completedAt: new Date().toISOString() }), false);
  assert.equal(isUntouchedWorkout({ ...blank, exercises: [{ ...blank.exercises[0]!, name: "Squat" }] }), false);
  assert.equal(isUntouchedWorkout({ ...blank, exercises: [{ ...blank.exercises[0]!, sets: [makeSet("lb", { plannedReps: "", actualReps: "5" })] }] }), false);
});

test("v201: a phone counts as empty only when nothing could be lost", () => {
  const state = defaultState();
  const at = new Date().toISOString();
  assert.equal(isEmptyLog(state), true);
  assert.equal(isEmptyLog({ ...state, workouts: [makeWorkout("lb", 90)] }), false);
  assert.equal(isEmptyLog({ ...state, goals: ["Run"] }), false);
  assert.equal(isEmptyLog({ ...state, coachProfile: "Nights" }), false);
  assert.equal(isEmptyLog({ ...state, scheduleContext: { events: [{ id: uid("event"), date: "2027-01-01", label: "Race" }], phases: [] } }), false);
  assert.equal(isEmptyLog({ ...state, scheduleContext: { events: [{ id: uid("event"), date: "2027-01-01", label: "Race", deletedAt: at }], phases: [] } }), true);
});

test("v201: one backup button, no separate checker, no HYROX switch", () => {
  assert.equal(existsSync(new URL("../app/views/backup-verification.tsx", import.meta.url)), false);
  assert.doesNotMatch(source("app/views/settings-backup.tsx"), /shareBackup|full backup/);
  assert.doesNotMatch(source("app/views/today-view.tsx"), /HYROX simulation/);
});

test("v201: the start picture is the app's dumbbell on its bright tile", () => {
  const png = readFileSync(new URL("../public/splash/splash-750x1334.png", import.meta.url));
  const width = png.readUInt32BE(16), parts: Buffer[] = [];
  for (let at = 8; at < png.length;) { const size = png.readUInt32BE(at); if (png.toString("ascii", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + size)); at += size + 12; }
  const raw = inflateSync(Buffer.concat(parts));
  const pixel = (x: number, y: number) => [...raw.subarray(y * (1 + width * 3) + 1 + x * 3, y * (1 + width * 3) + 4 + x * 3)];
  assert.deepEqual(pixel(375, 667), [0x11, 0x14, 0x0d], "the bar of the dumbbell");
  assert.deepEqual(pixel(375, 667 - 40), [0xc6, 0xff, 0x4a], "the tile above it");
  assert.deepEqual(pixel(5, 5), [0x10, 0x12, 0x0f]);
});

test("v201: adding a library exercise keeps the name your history already uses", () => {
  const press: CatalogExercise = { id: "ohp", slug: "ohp", name: "Barbell Overhead Press (OHP)", category: "Shoulders", svg: "", trackingType: "weight_reps", aliases: ["Overhead Press"] };
  const state = defaultState(), done = makeWorkout("lb", 90);
  assert.equal(loggedNameFor(state, [press], press), "Barbell Overhead Press (OHP)");
  done.status = "completed";
  done.exercises = [{ ...done.exercises[0]!, name: "Overhead Press", sets: [makeSet("lb", { completed: true, actualReps: "5", actualWeight: 95 })] }];
  assert.equal(loggedNameFor({ ...state, workouts: [done] }, [press], press), "Overhead Press");
});

const board = (lines: string) => `[FITLOG:3]\nWORKOUT|Cindy|2026-12-24\nCARDIO|Cindy\n${lines}\n[/FITLOG]`;

test("v201: a FITLOG CrossFit block opens the CrossFit screen filled in, and copies back the same", () => {
  for (const wod of ["20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats", "21-15-9 for time: thrusters 95 lb, pull-ups", "5 rounds for time, 15 min cap: 400 m run, 15 overhead squats (95/65 lb)", "12 min EMOM: 10 burpees", "4 rounds: 10 push-ups, 200 m row"]) {
    const workout = parseFitlog(board(`TYPE|crossfit\nWOD|${wod}`)), [activity] = workout.cardio;
    assert.equal(activity!.intervals, wod);
    assert.ok(isCrossfit(activity!) && isSimpleQuickActivityWorkout(workout, null));
    assert.ok(wodOf(activity!).moves.length > 0);
    assert.deepEqual(workout.importWarnings, []);
    const copied = workoutToFitlogV3(workout);
    assert.match(copied, /TYPE\|crossfit\nWOD\|/);
    assert.equal(parseFitlog(copied).cardio[0]!.intervals, wod);
  }
});

test("v201: small slips in a CrossFit block are read or explained, and a plain circuit is still a circuit", () => {
  assert.equal(parseFitlog(board("TYPE|crossfit\nMODE|summary\nWOD|15 min AMRAP\nMOVE|pull-ups|5\nMOVE|push-ups|10")).cardio[0]!.intervals, "15 min AMRAP: 5 pull-ups, 10 push-ups");
  assert.equal(parseFitlog(board("WOD|10 min AMRAP: 5 burpees")).cardio[0]!.activityType, "circuit");
  for (const wrong of ["TYPE|crossfit", "TYPE|crossfit\nWOD|see notes", "TYPE|crossfit\nMODE|segments\nSEGMENT|other|||Burpees"]) assert.throws(() => parseFitlog(board(wrong)), (error: unknown) => error instanceof Error && /WOD\|20 min AMRAP/.test(suggestFitlogFix(error.message) ?? ""));
  const circuit = parseFitlog(board("TYPE|circuit\nMODE|segments\nREPEAT|3\nSEGMENT|other|||Push-ups x15\nENDREPEAT")).cardio[0]!;
  assert.equal(circuit.name, "Cindy");
  assert.equal(isCrossfit(circuit), false);
});

test("v201: the AI is told how to write CrossFit and read a photo, and its own example imports", () => {
  for (const text of [FITLOG_V3_INSTRUCTIONS, FITLOG_V3_REMINDER]) assert.match(text, /photo[\s\S]*TYPE\|crossfit/);
  const example = /CARDIO\|Cindy\n.*\n.*/.exec(FITLOG_V3_INSTRUCTIONS)![0];
  assert.equal(parseFitlog(`[FITLOG:3]\nWORKOUT|A|2026-12-24\n${example}\n[/FITLOG]`).cardio.length, 1);
});

test("v201: a plan in normal words gets a request for the AI, a broken FITLOG keeps its own message", () => {
  assert.equal(isPlainPlan("Monday: squats 3 sets of 8 at 135, bench 3x8, then a 20 min run"), true);
  for (const text of ["", "hi", "[FITLOG:3]\nWORKOUT|A", "EXERCISE|Bench\nSET|5|100 lb total", "SET | 5 | 100 lb"]) assert.equal(isPlainPlan(text), false, text);
  const request = fitlogRequest("squats 3x8", "2026-12-24");
  assert.match(request, /MY WORKOUT\nsquats 3x8/);
  assert.match(request, /Today is 2026-12-24/);
  assert.ok(request.includes(FITLOG_V3_INSTRUCTIONS));
  assert.match(fitlogRequest(""), /photo of a workout/);
});

test("v201: a time in three boxes keeps every second and reads a watch time", () => {
  for (const minutes of [27.5, 0.75, 62.5, 27.3333, 1439.9833]) assert.ok(Math.abs(clockMinutes(clockParts(minutes))! - minutes) < 0.001, String(minutes));
  assert.deepEqual(clockParts(62.5), { h: "1", m: "2", s: "30" });
  assert.deepEqual(clockParts(null), { h: "", m: "", s: "" });
  assert.equal(clockMinutes({ h: "", m: "", s: "" }), null);
  assert.deepEqual(readTimeText("27:30"), { h: "", m: "27", s: "30" });
  assert.deepEqual(readTimeText("1:02:30"), { h: "1", m: "2", s: "30" });
  assert.deepEqual(readTimeText("27.5"), { h: "", m: "27", s: "30" });
  for (const text of ["27", "", "27:", "a:b", "1:2:3:4"]) assert.equal(readTimeText(text), null, text);
});

test("v201: five words cover every number from 1 to 10, for RPE and reps left", () => {
  assert.deepEqual(EFFORT_SCALE.map((step) => effortStep(step.value)), [...EFFORT_SCALE]);
  assert.deepEqual(["1", "6.4", "6.5", "7.5", "8.4", "9.5"].map((value) => effortStep(value)?.word), ["Easy", "Easy", "Comfortable", "Hard", "Hard", "Everything I had"]);
  for (const value of ["", "0", "11", "hard"]) assert.equal(effortStep(value), null, value);
  assert.deepEqual(EFFORT_SCALE.map((step) => effortStepForRir(step.rir)), [...EFFORT_SCALE]);
  assert.equal(effortStepForRir("9")?.word, "Easy");
});

test("v201: an untouched run leaves nothing behind, anything typed is kept", () => {
  const run = () => ({ ...parseFitlog("[FITLOG:3]\nWORKOUT|Run session|2026-12-24\nCARDIO|Run\nTYPE|run\nMODE|summary\nDURATION|30\n[/FITLOG]"), name: "Run session", source: "manual" as const, status: "active" as const });
  const change = (base: ReturnType<typeof run>, changes: object) => ({ ...base, cardio: [{ ...base.cardio[0]!, plannedDurationMin: null, ...changes }] });
  const empty = change(run(), {});
  assert.equal(isUntouchedActivity(empty), true);
  for (const typed of [{ actualDurationMin: 0.5 }, { actualDistanceKm: 1 }, { notes: "windy" }, { effort: "7" }, { ruckLoad: 20 }, { averageHr: 140 }, { roundsDone: 1 }]) assert.equal(isUntouchedActivity(change(run(), typed)), false, JSON.stringify(typed));
  assert.equal(isUntouchedActivity({ ...empty, status: "completed" }), false);
  assert.equal(isUntouchedActivity({ ...empty, name: "Training session" }), false);
  assert.equal(isUntouchedActivity({ ...run(), startedFromPlan: true }), true);
});

test("v201: the last pace comes from the last steady one of the same kind", () => {
  const base = parseFitlog("[FITLOG:3]\nWORKOUT|Run|2026-12-24\nCARDIO|Run\nTYPE|run\nMODE|summary\nDURATION|30\n[/FITLOG]");
  const done = (id: string, date: string, minutes: number, changes = {}) => ({ ...base, id, date, status: "completed" as const, cardio: [{ ...base.cardio[0]!, completed: true, actualDurationMin: minutes, actualDistanceKm: 5, ...changes }] });
  const history = [done("a", "2026-12-20", 27), done("b", "2026-12-22", 30), done("c", "2026-12-23", 50, { activityType: "walk" }), done("d", "2026-12-25", 20)];
  assert.equal(lastPace(base.cardio[0]!, base, history), "6:00");
  assert.equal(lastPace(base.cardio[0]!, base, []), "");
});

test("v201: Cardio pace only counts real runs, and one run has no fastest", () => {
  const rows = [{ minutes: 30, distanceKm: 5 }, { minutes: 50, distanceKm: 10 }, { minutes: 3, distanceKm: 1 }, { minutes: 20, distanceKm: null }, { minutes: null, distanceKm: 4 }];
  assert.deepEqual(cardioPaces(rows, "run"), [{ label: "average per km", value: "5:11" }, { label: "fastest, 5 km+", value: "5:00" }]);
  assert.deepEqual(cardioPaces(rows.slice(0, 1), "run"), [{ label: "average per km", value: "6:00" }]);
  assert.deepEqual(cardioPaces([{ minutes: 60, distanceKm: 24 }], "bike"), [{ label: "average km per hour", value: "24.0" }]);
  assert.deepEqual(cardioPaces(rows, "soccer"), []);
  assert.deepEqual(cardioPaces([], "run"), []);
});

test("v201: no old drop-down lists are left", () => {
  for (const file of readdirSync(new URL("../app/views", import.meta.url))) if (file.endsWith(".tsx")) assert.doesNotMatch(source(`app/views/${file}`), /<select\b|NativeSelect/, file);
});

test("v201: pins and hidden buttons never overlap, and lists the app filled in do not count as pins", () => {
  assert.deepEqual(pinnedButtons({}), []);
  assert.deepEqual(pinnedButtons({ quickLogActivities: ["run", "bike", "circuit", "yoga"] }), []);
  assert.deepEqual(pinnedButtons({ quickLogActivities: ["run", "bike", "circuit", "yoga"], hiddenActivities: [] }), ["run", "bike", "circuit", "yoga"], "chosen by hand");
  assert.deepEqual(buttonOrder({ quickLogActivities: ["run", "bike", "circuit", "yoga"] }, []).first, ["run", "bike", "circuit", "yoga"], "a new log starts with four");
  const hidden = withHidden(withPinned(defaultState().settings, ["crossfit", "swim"]), ["swim", "yoga"]);
  assert.deepEqual([pinnedButtons(hidden), hiddenButtons(hidden)], [["crossfit"], ["swim", "yoga"]]);
  const back = withPinToggled(hidden, "swim");
  assert.deepEqual([pinnedButtons(back), hiddenButtons(back)], [["crossfit", "swim"], ["yoga"]]);
  const order = buttonOrder(back, []);
  assert.ok(![...order.first, ...order.rest].includes("yoga"));
  const saved = prepareLoadedState(JSON.parse(JSON.stringify({ ...defaultState(), settings: back })));
  assert.deepEqual([saved.settings.quickLogActivities, saved.settings.hiddenActivities], [["crossfit", "swim"], ["yoga"]]);
});

test("v201: events and trips share one list, and removed ones stay out", () => {
  const rows = scheduleRows({ events: [{ id: "a", date: "2026-12-30", label: "Test" }, { id: "b", date: "2026-12-01", label: "Gone", deletedAt: "2026-12-02T00:00:00.000Z" }], phases: [{ id: "c", start: "2026-12-19", end: "2027-01-13", label: "Night shifts" }] });
  assert.deepEqual(rows.map((row) => [row.kind, row.label, row.end]), [["phase", "Night shifts", "2027-01-13"], ["event", "Test", "2026-12-30"]]);
  assert.deepEqual([dayDistance("2026-12-24", "2026-12-30"), dayDistance("2026-12-24", "2026-12-24"), dayDistance("2026-12-31", "2027-01-01")], ["in 6 days", "today", "tomorrow"]);
});

test("v201: muscles read as one short line", () => {
  assert.equal(musclesLine({ primary: ["Quads"], secondary: ["Glutes"] }), "Quads, then glutes");
  assert.equal(musclesLine({ primary: ["Lats", "Biceps"], secondary: [] }), "Lats and biceps");
  assert.equal(musclesLine(null), "Pick its muscles");
});
