import test from "node:test";
import assert from "node:assert/strict";
import { APP_RELEASE } from "../app/app-release";
import { defaultState, makeWorkout, makeSet } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";

test("v147: APP_RELEASE is v144", () => {
  assert.equal(APP_RELEASE, "v147");
});

test("v131: Coach brief in templates mode omits daily readiness and session noise unless recent history is opted in", () => {
  const state = defaultState();
  state.goals = ["Build upper chest", "Run a fast 10k"];
  state.coachProfile = "35yo athlete, full commercial gym, 4x/week.";
  state.bodyweightEntries = [
    { id: "bw-1", date: "2026-11-28", weight: 181.4, unit: "lb", updatedAt: "2026-11-28T12:00:00Z" },
  ];

  const completed = makeWorkout("lb", 90, "Heavy Pull");
  completed.status = "completed";
  completed.date = "2026-11-28";
  completed.exercises[0]!.name = "Weighted Pull-up";
  completed.exercises[0]!.sets = [makeSet("lb", { completed: true, actualReps: "8", actualWeight: 25, loadType: "weighted", weightMode: "added" })];

  const savedTemplate = makeWorkout("lb", 90, "Upper Strength Template");
  savedTemplate.status = "planned";
  savedTemplate.isTemplate = true;

  const queuedPlan = makeWorkout("lb", 90, "Tomorrow Cardio");
  queuedPlan.status = "planned";
  queuedPlan.date = "2026-11-30";

  state.workouts = [completed, savedTemplate, queuedPlan];

  const templateBrief = buildCoachPrompt(state, {
    mode: "new",
    days: 14,
    energy: "4",
    sleep: "5h poor",
    soreness: "Quads trashed",
    timeAvailable: "60 min",
    equipment: "Barbells, dumbbells, cables",
    restrictions: "No behind-the-neck pressing",
    schedule: "50 lb ruck tomorrow morning",
    request: "",
    emphasis: "Prioritize upper chest and rear delts",
    planKind: "templates",
    planCount: 3,
    templateStyle: "Push / Pull / Legs",
    templateDuration: "55 min",
    includeRecentHistory: false,
  }, "2026-11-29");

  assert.doesNotMatch(templateBrief, /\nTODAY\n/);
  assert.doesNotMatch(templateBrief, /Quads trashed/);
  assert.doesNotMatch(templateBrief, /5h poor/);
  assert.doesNotMatch(templateBrief, /SAVED PLANS — NOT YET COMPLETED/);
  assert.doesNotMatch(templateBrief, /Heavy Pull/);
  assert.match(templateBrief, /TEMPLATE REQUIREMENTS/);
  assert.match(templateBrief, /- Number of templates: 3/);
  assert.match(templateBrief, /- Split \/ routine style: Push \/ Pull \/ Legs/);
  assert.match(templateBrief, /- Target session length: 55 min/);
  assert.match(templateBrief, /- Equipment available: Barbells, dumbbells, cables/);
  assert.match(templateBrief, /- Injuries, avoidances, or constraints: No behind-the-neck pressing/);
  assert.match(templateBrief, /- Focus & priorities: Prioritize upper chest and rear delts/);
  assert.match(templateBrief, /EXISTING SAVED TEMPLATES[\s\S]*Upper Strength Template/);

  const withHistory = buildCoachPrompt(state, {
    mode: "new",
    days: 14,
    energy: "4",
    sleep: "5h",
    soreness: "Sore",
    timeAvailable: "",
    equipment: "Full gym",
    restrictions: "",
    schedule: "",
    request: "",
    planKind: "templates",
    planCount: 3,
    includeRecentHistory: true,
  }, "2026-11-29");
  assert.match(withHistory, /RECENT TRAINING REFERENCE — LAST 14 DAYS/);
  assert.match(withHistory, /Heavy Pull/);
  assert.doesNotMatch(withHistory, /\nTODAY\n/);

  const dailyBrief = buildCoachPrompt(state, {
    mode: "continue",
    days: 7,
    energy: "7",
    sleep: "7.5h",
    soreness: "Low",
    timeAvailable: "45",
    equipment: "Full gym",
    restrictions: "",
    schedule: "",
    request: "",
    planKind: "single",
  }, "2026-11-29");
  assert.match(dailyBrief, /\nTODAY\n/);
  assert.match(dailyBrief, /- Energy: 7\/10/);
});
