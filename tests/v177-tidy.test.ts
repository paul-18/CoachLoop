import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeCardio, makeWorkout, type ActivitySegment } from "../app/domain/training-types";
import { SessionReceiptCard } from "../app/views/session-receipt";

const interval = (id: string, status: ActivitySegment["status"]) => ({
  id, kind: "run", label: "", status, plannedDurationSec: 600, plannedDistanceM: null,
  actualDurationSec: status === "completed" ? 600 : null, actualDistanceM: null,
}) as ActivitySegment;

const summary = (statuses: ActivitySegment["status"][]) => {
  const workout = makeWorkout("lb", 90, "Track");
  workout.status = "completed";
  workout.exercises = [];
  workout.cardio = [{ ...makeCardio("run", "Repeats"), completed: statuses.every((status) => status !== "unknown"), segments: statuses.map((status, index) => interval(`s${index}`, status)) }];
  return renderToStaticMarkup(createElement(SessionReceiptCard, { receipt: { workout, unit: "lb", prCount: 0, streakWeeks: 1 }, onDismiss: () => {} }));
};

test("v177: a run with intervals left is called started, not done", () => {
  assert.match(summary(["completed", "unknown", "unknown"]), /1 started/);
  assert.doesNotMatch(summary(["completed", "unknown", "unknown"]), /1 done/);
  assert.match(summary(["completed", "completed"]), /1 done/);
});
