import assert from "node:assert/strict";
import test from "node:test";

import { APP_RELEASE } from "../app/app-release";
import { bodyweightTrendSeries, workoutDisplayTitle } from "../app/domain/progress-trends";
import type { BodyweightEntry, WorkoutSession } from "../app/domain/training-types";
import { GymFocusView } from "../app/views/focus-mode";
import { PlateKeypadSheet } from "../app/views/plate-keypad-sheet";
import { SessionReceiptCard } from "../app/views/session-receipt";

test("v145: APP_RELEASE is v145", () => {
  assert.equal(APP_RELEASE, "v145");
});

test("v145: bodyweightTrendSeries computes 7-day EMA and 7d delta in target unit", () => {
  const entries: BodyweightEntry[] = [
    { id: "bw1", date: "2026-11-28", weight: 180, unit: "lb", updatedAt: "2026-11-28T10:00:00Z" },
    { id: "bw2", date: "2026-11-30", weight: 179, unit: "lb", updatedAt: "2026-11-30T10:00:00Z" },
    { id: "bw3", date: "2026-12-02", weight: 178, unit: "lb", updatedAt: "2026-12-02T10:00:00Z" },
  ];
  const trend = bodyweightTrendSeries(entries, "lb");
  assert.equal(trend.points.length, 3);
  assert.equal(trend.points[0].raw, 180);
  assert.equal(trend.points[0].ema, 180);
  assert.equal(trend.latestEma, 179.3);
  assert.equal(trend.delta7d, -0.7);
});

test("v145: workoutDisplayTitle auto-titles generic Training session without mutating custom names", () => {
  const generic: WorkoutSession = {
    id: "w1",
    date: "2026-12-05",
    timezone: "UTC",
    createdAt: "2026-12-05T09:00:00Z",
    startedAt: "2026-12-05T09:00:00Z",
    completedAt: "2026-12-05T10:00:00Z",
    skippedAt: null,
    skipReason: "",
    name: "Training session",
    status: "completed",
    exercises: [
      { id: "e1", name: "Barbell Bench Press", restSec: 120, notes: "", coachNotes: "", sets: [], updatedAt: "2026-12-05T10:00:00Z" },
      { id: "e2", name: "Barbell Row", restSec: 120, notes: "", coachNotes: "", sets: [], updatedAt: "2026-12-05T10:00:00Z" },
    ],
    cardio: [],
    blockOrder: [{ type: "exercise", id: "e1" }, { type: "exercise", id: "e2" }],
    notes: "",
    sessionRpe: "",
    source: "manual",
    updatedAt: "2026-12-05T10:00:00Z",
  };
  assert.equal(workoutDisplayTitle(generic), "Barbell Bench Press & Barbell Row");

  const named: WorkoutSession = { ...generic, name: "Upper Power" };
  assert.equal(workoutDisplayTitle(named), "Upper Power");
});

test("v145: wildcard UI modules export expected components", () => {
  assert.equal(typeof GymFocusView, "function");
  assert.equal(typeof PlateKeypadSheet, "function");
  assert.equal(typeof SessionReceiptCard, "function");
});
