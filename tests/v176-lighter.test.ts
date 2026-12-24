import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import { exerciseSvgUrl, findCatalogMatch, loadExerciseCatalog } from "../app/domain/exercise-catalog";
import { exerciseIdentity } from "../app/domain/exercise-identity";
import { buildCoachPrompt, DEFAULT_COACH_PROFILE } from "../app/interchange/coach-export";
import { FITLOG_V3_INSTRUCTIONS, parseFitlog } from "../app/interchange/fitlog";
import { defaultState, type CoachOptions } from "../app/domain/training-types";

const options: CoachOptions = { mode: "new", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" };
const state = { ...structuredClone(defaultState()), coachProfile: DEFAULT_COACH_PROFILE };

test("v176: every example in the AI instructions imports as written", () => {
  const lines = FITLOG_V3_INSTRUCTIONS.split("\n");
  const from = (start: string, end: string) => lines.slice(lines.indexOf(start), lines.indexOf(end, lines.indexOf(start)) + 1);
  const body = [
    ...from("EXERCISE|Barbell Bench Press", "REST|45"),
    ...from("CARDIO|Garage circuit", "ENDREPEAT"),
    ...from("CARDIO|Sandbag drag practice", "REST|120"),
    "CARDIO|Run walk", "TYPE|run", "MODE|summary", "DURATION|24", "INTERVALS|6 x (3 min run / 1 min walk)",
    "MOBILITY|Hips", "TYPE|mobility", "MODE|summary", "DURATION|5", "MOVE|Adductor rock-back|2 x 8/side", "MOVE|Hip flexor stretch|2 x 30 sec",
  ];
  const workout = parseFitlog(["[FITLOG:3]", "WORKOUT|Examples|2026-12-24", ...body, "[/FITLOG]"].join("\n"));
  assert.equal(workout.exercises.length, 2);
  assert.equal(workout.cardio.length, 4);
  assert.deepEqual(workout.exercises[0].sets.map((set) => [Boolean(set.warmup), Boolean(set.dropSet), Boolean(set.failure)]), [[true, false, false], [false, false, false], [false, true, true]]);
});

test("v176: the brief is shorter and still has every section, the date and the rules", () => {
  for (const planKind of ["single", "multi_day", "templates"] as const) {
    const brief = buildCoachPrompt(state, { ...options, planKind, planCount: 3 }, "2026-12-24");
    for (const wanted of ["CURRENT DATE\n2026-12-24", "GOALS — RANKED", "RECORDED STRENGTH BENCHMARKS", "LATEST BODYWEIGHT", "REQUEST", "OUTPUT FORMAT", "SUPERSET|A", "WARMUP", "DROP FAILURE", "ENDREPEAT", "RUCKLOAD|", "EFFORT|", "MOVE|name|prescription", "INTERVALS|6 x (3 min run / 1 min walk)"]) assert.ok(brief.includes(wanted), `${planKind}: ${wanted}`);
    assert.ok(brief.length < 8500, `${planKind} is ${brief.length} characters`);
    assert.equal(brief.split("INTERVALS|6 x (3 min run / 1 min walk)").length, 2, "format rules are not repeated in the profile");
  }
  const noRules = buildCoachPrompt(state, { ...options, includeFitlogRules: false }, "2026-12-24");
  assert.match(noRules, /INTERVALS\|6 x \(3 min run/, "without the rules, the profile keeps its own");
  const own = buildCoachPrompt({ ...state, coachProfile: "My own words. MOVE|name|prescription please." }, options, "2026-12-24");
  assert.match(own, /My own words\. MOVE\|name\|prescription please\./);
});

test("v176: a borrowed picture keeps its own name and its own history", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(readFileSync("public/assets/exercises/exercises.json"))) as typeof fetch;
  try {
    const catalog = await loadExerciseCatalog();
    const machine = findCatalogMatch("45-Degree Back Extension Machine", catalog);
    assert.equal(machine?.svg, "svgs/back-extension.svg");
    assert.equal(machine?.name, "45-Degree Back Extension Machine");
    assert.notEqual(exerciseIdentity("45-Degree Back Extension Machine"), exerciseIdentity("Back Extension"));
    for (const [name, slug] of [["Farmers Walk", "farmers-carry"], ["Ball Slams", "medicine-ball-slams"]]) assert.equal(findCatalogMatch(name, catalog)?.slug, slug, name);
    assert.equal(findCatalogMatch("Pendlay Row", catalog), null);
  } finally { globalThis.fetch = original; }
});

test("v176: drawings stay light, and redrawn ones are fetched again", () => {
  const folder = "public/assets/exercises/";
  const drawings = readdirSync(folder).filter((file) => file.endsWith(".svg"));
  assert.equal(drawings.length, 120);
  assert.ok(drawings.reduce((sum, file) => sum + statSync(folder + file).size, 0) < 1_900_000);
  assert.equal(exerciseSvgUrl("svgs/hike.svg"), "./assets/exercises/hike.svg?2");
  assert.equal(exerciseSvgUrl("svgs/running.svg"), "./assets/exercises/running.svg");
});
