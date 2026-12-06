import assert from "node:assert/strict";
import test from "node:test";

import { APP_RELEASE } from "../app/app-release";
import { bodyweightTrendSeries } from "../app/domain/progress-trends";
import { defaultState, type BodyweightEntry } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseFitlog } from "../app/interchange/fitlog";

test("v149: APP_RELEASE is v148", () => {
  assert.equal(APP_RELEASE, "v149");
});

test("v149: bodyweightTrendSeries uses 7 calendar days for delta7d and deduplicates same-day entries", () => {
  const entries: BodyweightEntry[] = [
    { id: "bw1", date: "2026-11-01", weight: 185, unit: "lb", updatedAt: "2026-11-01T08:00:00Z" },
    { id: "bw2", date: "2026-11-29", weight: 181, unit: "lb", updatedAt: "2026-11-29T08:00:00Z" },
    { id: "bw3-old", date: "2026-12-06", weight: 190, unit: "lb", updatedAt: "2026-12-06T07:00:00Z" },
    { id: "bw3-new", date: "2026-12-06", weight: 180, unit: "lb", updatedAt: "2026-12-06T09:00:00Z" },
  ];
  const trend = bodyweightTrendSeries(entries, "lb");
  assert.equal(trend.points.length, 3);
  assert.equal(trend.points[2].id, "bw3-new");
  assert.equal(trend.points[2].raw, 180);
  // 2026-12-06 minus 7 days = 2026-11-29 (bw2), not bw1 (index 0)
  const expectedDelta = Number((trend.points[2].ema - trend.points[1].ema).toFixed(1));
  assert.equal(trend.delta7d, expectedDelta);
});

test("v149: parseFitlog v3 ignores [FITLOG:3] mentions in trailing prose after [/FITLOG]", () => {
  const source = [
    "[FITLOG:3]",
    "WORKOUT|Easy Run|2026-12-06",
    "CARDIO|Easy Run",
    "TYPE|run",
    "MODE|summary",
    "DURATION|30",
    "[/FITLOG]",
    "Paste this [FITLOG:3] block into Coach Loop.",
  ].join("\n");
  const parsed = parseFitlog(source, "lb");
  assert.equal(parsed.name, "Easy Run");
  assert.equal(parsed.cardio.length, 1);
  assert.equal(parsed.cardio[0].activityType, "run");
});

test("v149: buildCoachPrompt routes emphasis note to ATHLETE NOTE without replacing REQUEST", () => {
  const state = defaultState();
  const prompt = buildCoachPrompt(
    state,
    {
      mode: "continue",
      planKind: "single",
      days: 7,
      energy: "8",
      sleep: "",
      soreness: "",
      restrictions: "",
      schedule: "",
      equipment: "",
      timeAvailable: "",
      emphasis: "tight hamstrings, 45 min",
      request: "   ",
    },
    "2026-12-06",
  );
  assert.ok(prompt.includes("Recommend my next workout based on my recent training, recovery, and goals."));
  assert.ok(prompt.includes("tight hamstrings, 45 min"));
});
