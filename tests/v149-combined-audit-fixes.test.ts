import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE } from "../app/app-release";
import { bodyweightTrendSeries } from "../app/domain/progress-trends";
import { makeCardio, makeWorkout, type BodyweightEntry } from "../app/domain/training-types";
import { SessionReceiptCard } from "../app/views/session-receipt";

test("v149: APP_RELEASE is v149", () => {
  assert.equal(APP_RELEASE, "v149");
});

test("v149: bodyweightTrendSeries breaks same-date ties by parsed epoch across timezone offsets", () => {
  const entries: BodyweightEntry[] = [
    // 13:00Z is later than 07:00-05:00 (12:00Z), even though "2026-12-06T07:00:00-05:00" vs "2026-12-06T13:00:00Z"
    // Compare 2026-12-06T12:00:00-05:00 (17:00Z) vs 2026-12-06T13:00:00Z (13:00Z):
    // String compare puts "13:00:00Z" > "12:00:00-05:00", whereas epoch puts -05:00 (17:00Z) as newer!
    { id: "bw-utc", date: "2026-12-06", weight: 185, unit: "lb", updatedAt: "2026-12-06T13:00:00Z" },
    { id: "bw-est", date: "2026-12-06", weight: 180, unit: "lb", updatedAt: "2026-12-06T12:00:00-05:00" },
  ];
  const trend = bodyweightTrendSeries(entries, "lb");
  assert.equal(trend.points.length, 1);
  assert.equal(trend.points[0].id, "bw-est");
  assert.equal(trend.points[0].raw, 180);
});

test("v149: SessionReceiptCard counts working sets only, uses auto-title, and shows cardio duration/distance", () => {
  const strength = makeWorkout("lb", 90, "Training session");
  strength.status = "completed";
  strength.exercises[0].name = "Barbell Bench Press";
  const s1 = strength.exercises[0].sets[0];
  strength.exercises[0].sets = [
    { ...s1, id: "w", warmup: true, completed: true, actualReps: "10", actualWeight: 95 },
    { ...s1, id: "skip", skipped: true, completed: true, actualReps: "5", actualWeight: 135 },
    { ...s1, id: "work", warmup: false, skipped: false, completed: true, actualReps: "5", actualWeight: 185 },
  ];

  const strengthHtml = renderToStaticMarkup(
    createElement(SessionReceiptCard, {
      receipt: { workout: strength, unit: "lb", prCount: 0, streakWeeks: 1 },
      onDismiss: () => {},
    }),
  );
  assert.match(strengthHtml, /Barbell Bench Press/);
  assert.match(strengthHtml, /1 done/);
  assert.doesNotMatch(strengthHtml, /3 done/);

  const cardioOnly = makeWorkout("lb", 90, "Morning Run");
  cardioOnly.status = "completed";
  cardioOnly.exercises = [];
  const run = makeCardio("run", "Morning Run");
  run.completed = true;
  run.actualDurationMin = 42;
  run.actualDistanceKm = 7.5;
  cardioOnly.cardio = [run];
  cardioOnly.blockOrder = [{ type: "activity", id: run.id }];

  const cardioHtml = renderToStaticMarkup(
    createElement(SessionReceiptCard, {
      receipt: { workout: cardioOnly, unit: "lb", prCount: 0, streakWeeks: 2 },
      onDismiss: () => {},
    }),
  );
  assert.match(cardioHtml, /42 min/);
  assert.match(cardioHtml, /7\.5 km/);
  assert.doesNotMatch(cardioHtml, /0 done/);
});
