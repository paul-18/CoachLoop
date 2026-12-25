import assert from "node:assert/strict";
import test from "node:test";
import { parseWod, wodText } from "../app/domain/crossfit";
import { parseFitlogWithRecovery } from "../app/interchange/fitlog";

test("v203: short CrossFit names such as T2B and C2B are kept when a workout is pasted", () => {
  const line = (text: string) => { const wod = parseWod(text); assert.ok(wod, text); return wodText(wod); };
  assert.equal(line("AMRAP in 12 minutes of:\n10 wall balls\n10 T2B"), "12 min AMRAP: 10 wall balls, 10 T2B");
  assert.equal(line("AMRAP 7\n7 thrusters\n7 C2B"), "7 min AMRAP: 7 thrusters, 7 C2B");
  assert.equal(line("3 rounds for time: 10 K2E, 5 burpees"), "3 rounds for time: 10 K2E, 5 burpees");
  // A lone number or letter is still not a move.
  assert.equal(line("AMRAP 7\n7 thrusters\n7\nA"), "7 min AMRAP: 7 thrusters");
});

test("v203: a FITLOG load written with a comma is read", () => {
  const load = (text: string) => {
    const result = parseFitlogWithRecovery(`[FITLOG:3]\nWORKOUT|A|2026-12-25\nEXERCISE|Leg Press\nSET|8|${text}\nREST|60\n[/FITLOG]`, "lb", {});
    const set = result.exercises[0]!.sets[0]!;
    return [set.plannedWeight, set.unit];
  };
  assert.deepEqual(load("1,000 lb total"), [1000, "lb"]);
  assert.deepEqual(load("42,5 kg total"), [42.5, "kg"]);
  assert.deepEqual(load("175 lb total"), [175, "lb"]);
});

test("v203: caps, rounds and joined-up headings on a gym board are read", () => {
  const line = (text: string) => { const wod = parseWod(text); assert.ok(wod, text); return wodText(wod); };
  assert.equal(line("For Time (20:00 cap)\n50 wall balls\n40 T2B"), "For time, 20 min cap: 50 wall balls, 40 T2B");
  assert.equal(line("For time, cap 15:00\n50 wall balls"), "For time, 15 min cap: 50 wall balls");
  assert.equal(line("12:00 AMRAP\n5 burpees"), "12 min AMRAP: 5 burpees");
  assert.equal(line("3 RDS for time: 10 burpees"), "3 rounds for time: 10 burpees");
  assert.equal(line("For time: 40/30 cal bike, 20 C&J"), "For time: 40/30 cal bike, 20 C&J");
  assert.equal(line("AMRAP10: 5 burpees"), "10 min AMRAP: 5 burpees");
  assert.equal(line("5RFT: 10 burpees"), "5 rounds for time: 10 burpees");
  assert.equal(line("EMOM 12 - 5 V-ups"), "12 min EMOM: 5 V-ups");
  // A time inside a move is left alone.
  assert.equal(line("3 rounds for time: 400 m run, 2:00 rest"), "3 rounds for time: 400 m run, 2:00 rest");
});
