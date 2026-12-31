import assert from "node:assert/strict";
import test from "node:test";
import { parseFitlogWithRecovery } from "../app/interchange/fitlog";

const read = (body: string, known?: ReadonlySet<string>) => parseFitlogWithRecovery(`[FITLOG:3]\nWORKOUT|Upper|2027-01-02\n${body}\n[/FITLOG]`, "lb", {}, known);
const lift = (name: string, extra = "") => `EXERCISE|${name}\nSET|5|95 lb total${extra}`;
const pairs = (body: string) => read(body).exercises.map((exercise, _, all) => exercise.supersetId ? all.findIndex((other) => other.supersetId === exercise.supersetId) : -1);

test("v242: C2 Rower keeps its name, and A1 with A2 still loses its label", () => {
  assert.equal(read(lift("C2 Rower")).exercises[0]!.name, "C2 Rower");
  assert.deepEqual(read(`${lift("C2 Rower")}\n${lift("A1 Row")}\n${lift("A2 Curl")}`).exercises.map((exercise) => exercise.name), ["C2 Rower", "Row", "Curl"]);
});

test("v242: a number left in history by an older paste no longer keeps the name apart", () => {
  assert.equal(read(lift("1. Barbell Row"), new Set(["1. barbell row", "barbell row"])).exercises[0]!.name, "Barbell Row");
  assert.equal(read(lift("1. My lift"), new Set(["1. my lift"])).exercises[0]!.name, "1. My lift");
});

test("v242: an effort one column late is still an effort", () => {
  const set = read(lift("Row", "||RPE 7")).exercises[0]!;
  assert.deepEqual([set.sets[0]!.plannedRpe, set.coachNotes], ["7", ""]);
});

test("v242: supersets named in a ring or a chain are one superset, and others are left alone", () => {
  assert.deepEqual(pairs(`${lift("Row", "\nSUPERSET|Curl")}\n${lift("Curl", "\nSUPERSET|Dip")}\n${lift("Dip", "\nSUPERSET|Row")}`), [0, 0, 0]);
  assert.deepEqual(pairs(`${lift("Row", "\nSUPERSET|Curl")}\n${lift("Curl", "\nSUPERSET|Dip")}\n${lift("Dip")}`), [0, 0, 0]);
  assert.deepEqual(pairs(`${lift("Row", "\nSUPERSET|Curl")}\n${lift("Curl", "\nSUPERSET|Row")}\n${lift("Dip", "\nSUPERSET|Fly")}\n${lift("Fly", "\nSUPERSET|Dip")}`), [0, 0, 2, 2]);
  // Curl already belongs to B with Dip, so naming it does not pull it out.
  assert.deepEqual(pairs(`${lift("Row", "\nSUPERSET|Curl")}\n${lift("Curl", "\nSUPERSET|B")}\n${lift("Dip", "\nSUPERSET|B")}`), [-1, 1, 1]);
});

test("v242: a pair found from its names is not also called lost", () => {
  const workout = read(`${lift("A1. Row", "\nSUPERSET|A")}\n${lift("A2. Curl")}`);
  assert.ok(workout.exercises[0]!.supersetId);
  assert.ok(!workout.importWarnings!.some((warning) => /not in a superset/.test(warning)));
});

test("v242: a table that starts with the tag is read", () => {
  const table = "| [FITLOG:3] | | |\n|---|---|---|\n| WORKOUT | Upper | 2027-01-02 |\n| EXERCISE | Row | |\n| SET | 5 | 95 lb total |\n| [/FITLOG] | | |";
  assert.equal(parseFitlogWithRecovery(table).exercises[0]!.sets[0]!.plannedWeight, 95);
});
