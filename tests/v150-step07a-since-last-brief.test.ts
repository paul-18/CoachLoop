import assert from "node:assert/strict";
import test from "node:test";

import { buildCoachPrompt } from "../app/interchange/coach-export";
import { defaultState, makeWorkout, type CoachOptions } from "../app/domain/training-types";

const baseOptions: CoachOptions = {
  mode: "continue",
  days: 7,
  since: "2026-12-19",
  sinceAt: "2026-12-19T12:00:00.000Z",
  energy: "",
  sleep: "",
  soreness: "",
  restrictions: "",
  schedule: "",
  equipment: "",
  timeAvailable: "",
  request: "",
};

test("FIX-03: sinceAt excludes completed and skipped sessions before or at exact cursor instant and includes after", () => {
  const state = defaultState();

  const before = {
    ...makeWorkout("lb", 90, "Morning Lift Before Cursor"),
    id: "w-before",
    date: "2026-12-19",
    status: "completed" as const,
    createdAt: "2026-12-19T08:00:00.000Z",
    completedAt: "2026-12-19T09:00:00.000Z",
    updatedAt: "2026-12-19T09:00:00.000Z",
  };
  const exact = {
    ...makeWorkout("lb", 90, "Exact Boundary Lift"),
    id: "w-exact",
    date: "2026-12-19",
    status: "completed" as const,
    createdAt: "2026-12-19T11:00:00.000Z",
    completedAt: "2026-12-19T12:00:00.000Z",
    updatedAt: "2026-12-19T12:00:00.000Z",
  };
  const after = {
    ...makeWorkout("lb", 90, "Afternoon Lift After Cursor"),
    id: "w-after",
    date: "2026-12-19",
    status: "completed" as const,
    createdAt: "2026-12-19T15:00:00.000Z",
    completedAt: "2026-12-19T16:00:00.000Z",
    updatedAt: "2026-12-19T16:00:00.000Z",
  };

  const skipBefore = {
    ...makeWorkout("lb", 90, "Skipped Before Cursor"),
    id: "s-before",
    date: "2026-12-19",
    status: "skipped" as const,
    createdAt: "2026-12-19T08:00:00.000Z",
    skippedAt: "2026-12-19T09:30:00.000Z",
    updatedAt: "2026-12-19T09:30:00.000Z",
  };
  const skipExact = {
    ...makeWorkout("lb", 90, "Skipped Exact Cursor"),
    id: "s-exact",
    date: "2026-12-19",
    status: "skipped" as const,
    createdAt: "2026-12-19T11:00:00.000Z",
    skippedAt: "2026-12-19T12:00:00.000Z",
    updatedAt: "2026-12-19T12:00:00.000Z",
  };
  const skipAfter = {
    ...makeWorkout("lb", 90, "Skipped After Cursor"),
    id: "s-after",
    date: "2026-12-19",
    status: "skipped" as const,
    createdAt: "2026-12-19T14:00:00.000Z",
    skippedAt: "2026-12-19T14:30:00.000Z",
    updatedAt: "2026-12-19T14:30:00.000Z",
  };

  state.workouts = [before, exact, after, skipBefore, skipExact, skipAfter];
  const prompt = buildCoachPrompt(state, baseOptions, "2026-12-19");

  assert.doesNotMatch(prompt, /Morning Lift Before Cursor/);
  assert.doesNotMatch(prompt, /Exact Boundary Lift/);
  assert.match(prompt, /Afternoon Lift After Cursor/);

  assert.doesNotMatch(prompt, /Skipped Before Cursor/);
  assert.doesNotMatch(prompt, /Skipped Exact Cursor/);
  assert.match(prompt, /Skipped After Cursor/);
});
