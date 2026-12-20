import assert from "node:assert/strict";
import test from "node:test";

import { defaultState, localDate, makeWorkout } from "../app/domain/training-types";
import { resolveSessionReceipt, type SessionReceiptSummary } from "../app/views/session-receipt";

test("FIX-05: resolveSessionReceipt updates receipt values after History edit and clears on delete", () => {
  const state = defaultState();
  const workout = {
    ...makeWorkout("lb", 90, "Upper A"),
    id: "w-receipt",
    date: localDate(),
    status: "completed" as const,
    completedAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
  };
  workout.exercises[0]!.sets = [
    {
      ...workout.exercises[0]!.sets[0]!,
      loadType: "weighted",
      plannedReps: "5",
      plannedWeight: 185,
      actualReps: "5",
      actualWeight: 185,
      completed: true,
    },
  ];
  state.workouts = [workout];

  const staleReceipt: SessionReceiptSummary = {
    workout,
    unit: "lb",
    prCount: 1,
    streakWeeks: 1,
  };

  // Simulate editing the completed workout in History (e.g. name + weight changed to 205)
  const editedWorkout = {
    ...workout,
    name: "Upper A (Edited)",
    updatedAt: "2026-12-19T10:15:00.000Z",
    exercises: [
      {
        ...workout.exercises[0]!,
        sets: [
          {
            ...workout.exercises[0]!.sets[0]!,
            actualWeight: 205,
          },
        ],
      },
    ],
  };
  const editedState = { ...state, workouts: [editedWorkout] };

  const resolved = resolveSessionReceipt(staleReceipt, editedState);
  assert.ok(resolved);
  assert.equal(resolved.workout.name, "Upper A (Edited)");
  assert.equal(resolved.workout.exercises[0]?.sets[0]?.actualWeight, 205);

  // Simulate deleting the workout
  const deletedState = { ...state, workouts: [] };
  assert.equal(resolveSessionReceipt(staleReceipt, deletedState), null);
});
