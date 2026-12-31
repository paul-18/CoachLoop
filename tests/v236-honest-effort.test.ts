import assert from "node:assert/strict";
import test from "node:test";
import { buildCoachPrompt, buildQuickTrainingExtract, workoutToText } from "../app/interchange/coach-export";
import { workoutComplianceSummary } from "../app/domain/compliance-summary";
import { effortOver, setMissingEffort } from "../app/domain/effort-target";
import { moreWeightHint } from "../app/domain/ready-for-more";
import { substituteExercise } from "../app/domain/training-workflow";
import { DEFAULT_COACH_BRIEF_SECTIONS, defaultState, localDate, makeExercise, makeSet, makeWorkout, type CoachOptions, type ExerciseBlock, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";

const NOTE = "Effort not recorded means unknown. Do not read it as on target, and do not raise a load because of it. Hold the load or ask me.";
/** Ticked without typing anything, as the app saves it. */
const ticked = (more: Partial<TrainingSet> = {}): TrainingSet => makeSet("lb", { plannedReps: "5", plannedWeight: 185, actualReps: "5", actualWeight: 185, loadType: "weighted", weightMode: "total", plannedRpe: "7", completed: true, completedAsPlanned: true, ...more });
/** Effort typed or chosen: the app no longer calls the set "as planned". */
const felt = (rpe: string, more: Partial<TrainingSet> = {}) => ticked({ rpe, completedAsPlanned: false, ...more });
const lift = (sets: TrainingSet[], name = "Barbell Bench Press"): ExerciseBlock => ({ ...makeExercise("lb", 90, name), sets });
const session = (...exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 90, "Push"), date: localDate(), status: "completed", completedAt: new Date().toISOString(), startedFromPlan: true, exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) });
const lines = (...exercises: ExerciseBlock[]) => workoutToText(session(...exercises)).split("\n").filter((line) => line.startsWith("- "));
const count = (text: string, part: string) => text.split(part).length - 1;
const options = { mode: "new", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" } as unknown as CoachOptions;
const state = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });

test("v236: three ticked sets with a target say the effort is unknown, once", () => {
  assert.deepEqual(lines(lift([ticked(), ticked(), ticked()])), ["- Sets 1–3: 185 lb total × 5 (reps and load as planned)", "- Effort: NOT RECORDED (target RPE 7)"]);
  const text = buildCoachPrompt(state(session(lift([ticked(), ticked(), ticked()]))), options);
  assert.doesNotMatch(text, /completed as prescribed/);
  assert.equal(count(text, "- Effort: NOT RECORDED"), 1);
  assert.equal(count(text, NOTE), 1);
  assert.ok(text.indexOf(NOTE) < text.indexOf("TRAINING — LAST 7 DAYS"));
});

test("v236: one recorded effort shows with its target and a count", () => {
  assert.deepEqual(lines(lift([ticked(), ticked(), felt("9")])), ["- Sets 1–2: 185 lb total × 5 (reps and load as planned)", "- Set 3: 185 lb total × 5 @ RPE 9 (target RPE 7)", "- Effort recorded on 1 of 3 working sets"]);
  assert.deepEqual(lines(lift([felt("7"), felt("8")])), ["- Set 1: 185 lb total × 5 @ RPE 7 (target RPE 7)", "- Set 2: 185 lb total × 5 @ RPE 8 (target RPE 7)"]);
});

test("v236: typed reps, missed reps and reps in a range still say the effort is unknown", () => {
  assert.deepEqual(lines(lift([ticked({ completedAsPlanned: false })])), ["- Set 1: 185 lb total × 5 (reps and load as planned)", "- Effort: NOT RECORDED (target RPE 7)"]);
  assert.deepEqual(lines(lift([ticked({ plannedReps: "6-8", actualReps: "7", completedAsPlanned: false })])), ["- Set 1: actual 185 lb total × 7; planned 185 lb total × 6-8 @ target RPE 7", "- Effort: NOT RECORDED (target RPE 7)"]);
  assert.deepEqual(lines(lift([felt("9", { actualReps: "4" }), ticked()])), ["- Set 1: actual 185 lb total × 4 @ RPE 9; planned 185 lb total × 5 @ target RPE 7", "- Set 2: 185 lb total × 5 (reps and load as planned)", "- Effort recorded on 1 of 2 working sets"]);
});

test("v236: without an effort target every word stays as it was", () => {
  const plain = { plannedRpe: "" };
  assert.deepEqual(lines(lift([ticked(plain), ticked(plain)])), ["- Sets 1–2: completed as prescribed (185 lb total × 5)"]);
  assert.deepEqual(lines(lift([felt("9", plain)])), ["- Set 1: actual 185 lb total × 5 @ RPE 9; planned 185 lb total × 5"]);
  assert.doesNotMatch(buildCoachPrompt(state(session(lift([ticked(plain)]))), options), /Effort not recorded|NOT RECORDED/);
});

test("v236: RIR, warm-ups, skipped sets, failure and mixed targets", () => {
  assert.deepEqual(lines(lift([ticked({ plannedRpe: "", plannedRir: "2" })])), ["- Set 1: 185 lb total × 5 (reps and load as planned)", "- Effort: NOT RECORDED (target RIR 2)"]);
  assert.deepEqual(lines(lift([ticked({ plannedRpe: "", plannedRir: "2", rir: "1", completedAsPlanned: false })])), ["- Set 1: 185 lb total × 5 @ RIR 1 (target RIR 2)"]);
  const warm = lines(lift([ticked({ warmup: true })]));
  assert.equal(warm.length, 1, "a warm-up is never called not recorded");
  assert.match(warm[0]!, /completed as prescribed \(185 lb total × 5 \(warm-up\)\)/);
  const skipped = lines(lift([felt("7"), ticked({ completed: false, skipped: true, completedAsPlanned: false, actualReps: "", actualWeight: null })]));
  assert.equal(skipped.length, 2, "a skipped set is not an unknown effort");
  assert.match(skipped[1]!, /SKIPPED/);
  const failed = lines(lift([ticked(), ticked({ failure: true, plannedFailure: true })]));
  assert.ok(failed.includes("- Effort recorded on 1 of 2 working sets"));
  assert.ok(failed[1]!.includes("to failure"));
  assert.ok(lines(lift([ticked(), ticked({ plannedRpe: "8-9" })])).includes("- Effort: NOT RECORDED (target RPE 8-9)"));
  const hold = lines(lift([ticked({ loadType: "unrecorded", plannedWeight: null, actualWeight: null, plannedReps: "40 sec", actualReps: "40 sec" })], "Plank"));
  assert.equal(hold[0], "- Set 1: 40 sec (as planned)", "no load was planned or lifted");
});

test("v236: a superset and a swap halfway each get their own line", () => {
  const pair = [{ ...lift([ticked()]), supersetId: "s" }, { ...lift([ticked(), felt("8")], "Barbell Row"), supersetId: "s" }];
  const text = workoutToText(session(...pair));
  assert.equal(count(text, "Effort: NOT RECORDED"), 1);
  assert.equal(count(text, "Effort recorded on 1 of 2"), 1);
  const before = session(lift([ticked(), ticked({ completed: false, completedAsPlanned: false, actualReps: "", actualWeight: null })]));
  const swapped = substituteExercise({ ...before, status: "active", completedAt: null }, before.exercises[0]!.id, "Dumbbell Bench Press", "lb");
  const done = { ...swapped, status: "completed" as const, exercises: swapped.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => set.completed || set.skipped ? set : { ...set, completed: true, actualReps: "5", actualWeight: 60 }) })) };
  const asked = done.exercises.filter((item) => item.sets.some((set) => set.completed && (set.plannedRpe || set.plannedRir))).length;
  assert.ok(asked >= 1);
  assert.equal(count(workoutToText(done), "Effort: NOT RECORDED"), asked);
});

test("v236: the note follows what is really in the summary", () => {
  const unknown = session(lift([ticked()]));
  assert.equal(count(buildQuickTrainingExtract(state(unknown), "last"), NOTE), 1);
  assert.doesNotMatch(buildQuickTrainingExtract(state(unknown), "last"), /completed as prescribed/);
  assert.doesNotMatch(buildQuickTrainingExtract(state(session(lift([felt("7")]))), "last"), /Effort not recorded/);
  const off = { ...options, includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, recentTraining: false } } as CoachOptions;
  assert.equal(count(buildCoachPrompt(state(unknown), off), NOTE), 0);
  const templates = buildCoachPrompt(state(unknown), { ...options, planKind: "templates", includeRecentHistory: true } as CoachOptions);
  assert.equal(count(templates, NOTE), 1);
  const planned = { ...session(lift([ticked({ completed: false, completedAsPlanned: false, actualReps: "", actualWeight: null })])), status: "planned" as const, completedAt: null };
  assert.doesNotMatch(buildCoachPrompt(state(planned), options), /NOT RECORDED/);
});

test("v236: the +5 lb words look at the last working set", () => {
  const todo = [ticked({ completed: false, completedAsPlanned: false, actualReps: "", actualWeight: null })];
  const every = "You got every rep last time.";
  assert.equal(moreWeightHint(todo, [felt("7"), felt("9")]), null);
  assert.equal(moreWeightHint(todo, [felt("9"), felt("7")]), every);
  assert.equal(moreWeightHint(todo, [felt("6")]), every);
  assert.equal(moreWeightHint(todo, [felt("7"), ticked()]), `${every} Effort wasn’t recorded.`);
  assert.equal(moreWeightHint(todo, [ticked({ plannedRpe: "" })]), every);
  assert.equal(moreWeightHint(todo, [felt("8", { plannedRpe: "7-8" })]), every);
  assert.equal(moreWeightHint(todo, [felt("8.5", { plannedRpe: "7-8" })]), null);
  const rir = (left: string, plan = "2") => [ticked({ plannedRpe: "", plannedRir: plan, rir: left, completedAsPlanned: false })];
  assert.equal(moreWeightHint(todo, rir("1")), null);
  assert.equal(moreWeightHint(todo, rir("2")), every);
  assert.equal(moreWeightHint(todo, rir("1", "1-2")), every);
  assert.equal(moreWeightHint(todo, rir("0", "1-2")), null);
  assert.equal(moreWeightHint(todo, [felt("7", { actualReps: "4" })]), null, "a missed rep still means no hint");
});

test("v236: the History badge", () => {
  const badge = (...sets: TrainingSet[]) => { const workout = session(lift(sets)); return workoutComplianceSummary(workout, [workout]).badge; };
  assert.equal(badge(ticked(), felt("8")), "Harder than planned");
  assert.equal(badge(ticked(), felt("7.5")), "As prescribed");
  assert.equal(badge(ticked(), ticked()), "Reps and load as planned");
  assert.equal(badge(ticked({ plannedRpe: "" })), "As prescribed");
  assert.equal(badge(felt("9", { actualReps: "3" })), "1/1 sets", "only where it said As prescribed before");
  assert.equal(effortOver(ticked({ failure: true })), 3, "failing a set planned at 7 is harder");
  assert.equal(effortOver(ticked({ failure: true, plannedFailure: true })), 0);
});

test("v236: only the last finished working set is asked about", () => {
  const last = ticked();
  assert.equal(setMissingEffort(lift([ticked(), last]))?.id, last.id);
  assert.equal(setMissingEffort(lift([last, ticked({ completed: false, skipped: true })]))?.id, last.id);
  assert.equal(setMissingEffort(lift([last, ticked({ completed: false })])), undefined);
  for (const more of [{ rpe: "8" }, { failure: true }, { plannedRpe: "" }, { warmup: true }]) assert.equal(setMissingEffort(lift([ticked(more)])), undefined);
});
