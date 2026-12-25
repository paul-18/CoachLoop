import assert from "node:assert/strict";
import test from "node:test";
import { defaultState, type CoachOptions } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { FITLOG_FIX_REQUEST, fitlogRequest, parseFitlogBatchWithRecovery } from "../app/interchange/fitlog";

const base: CoachOptions = { mode: "new", days: 7, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "", equipment: "", timeAvailable: "", request: "" };
const days = [1, 2, 3, 4, 5];
const block = (n: number) => `[FITLOG:3]\nWORKOUT|Day ${n}|2026-12-${25 + n}\nEXERCISE|Barbell Bench Press\nSET|8|135 lb total|RPE 7\nREST|120\n[/FITLOG]`;

test("v209: several workouts or templates are asked for in one box, in new and old chats", () => {
  for (const mode of ["new", "continue"] as const) for (const planKind of ["multi_day", "templates"] as const) for (const includeFitlogRules of [true, false]) {
    const prompt = buildCoachPrompt(defaultState(), { ...base, mode, planKind, planCount: 5, includeFitlogRules }, "2026-12-25");
    const label = `${mode} ${planKind} rules:${includeFitlogRules}`;
    assert.match(prompt, /all together in ONE fenced plain-text code block/, label);
    assert.match(prompt, /\(FITLOG 1\), \(FITLOG 2\)/, label);
    assert.match(prompt, /stays 3 in every workout/, label);
    assert.doesNotMatch(prompt, /its own fenced|in its own \[FITLOG|in its own FITLOG block|exactly one complete FITLOG/i, label);
  }
});

test("v209: one workout or one template is asked for as before", () => {
  for (const options of [{ planKind: "single" }, { planKind: "templates", planCount: 1 }] as const) {
    const prompt = buildCoachPrompt(defaultState(), { ...base, ...options }, "2026-12-25");
    assert.match(prompt, /exactly one complete FITLOG workout inside one fenced/);
    assert.doesNotMatch(prompt, /FITLOG 2\)/);
  }
});

test("v209: asking again, or sending a plan or photo, also asks for one box", () => {
  for (const text of [FITLOG_FIX_REQUEST, fitlogRequest("Mon squats, Tue run", "2026-12-25"), fitlogRequest("", "2026-12-25")]) assert.match(text, /together in the one code block/);
});

test("v209: one paste with labels gives every workout, and separate boxes still work", () => {
  const answers = {
    labels: `\`\`\`text\n${days.map((n) => `(FITLOG ${n})\n${block(n)}`).join("\n\n")}\n\`\`\``,
    copied: days.map((n) => `(FITLOG ${n})\n${block(n)}`).join("\n"),
    headings: days.map((n) => `### FITLOG ${n}: Upper\n${block(n)}`).join("\n\n"),
    unlabelled: days.map(block).join("\n"),
    separate: `Here is why.\n${days.map((n) => `**Day ${n}**\n\`\`\`text\n${block(n)}\n\`\`\``).join("\n")}`,
  };
  for (const [name, text] of Object.entries(answers)) {
    const { workouts, skippedBlocks } = parseFitlogBatchWithRecovery(text);
    assert.deepEqual(workouts.map((workout) => workout.name), days.map((n) => `Day ${n}`), name);
    assert.ok(workouts.every((workout) => workout.exercises[0]?.sets.length === 1 && !workout.coachNotes && !workout.importWarnings?.length), name);
    assert.equal(skippedBlocks.length, 0, name);
  }
});
