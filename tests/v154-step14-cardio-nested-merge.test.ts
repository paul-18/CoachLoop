import assert from "node:assert/strict";
import test from "node:test";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { validateLocalState } from "../app/persistence/training-validation";
import { defaultState, makeWorkout } from "../app/domain/training-types";

test("Step 14: restore-merge preserves concurrent item-level edits to cardio segments, efforts, and mobilityMoves", () => {
  const T1 = "2026-12-10T10:00:00.000Z";
  const T2 = "2026-12-10T10:05:00.000Z";
  const T3 = "2026-12-10T10:10:00.000Z";

  const baseWorkout = {
    ...makeWorkout("lb", 90, "Conditioning"),
    id: "w-cardio-merge",
    date: "2026-12-10",
    status: "completed" as const,
    exercises: [],
    updatedAt: T1,
    cardio: [
      {
        id: "c-1",
        activityType: "run" as const,
        name: "Track Intervals",
        loggingStyle: "routine" as const,
        plannedDurationMin: 30,
        actualDurationMin: 30,
        plannedDistanceKm: 5,
        actualDistanceKm: 5,
        ruckLoad: null,
        ruckLoadUnit: "lb" as const,
        averageHr: null,
        elevationM: null,
        pace: "",
        intensity: "",
        intervals: "",
        effort: "",
        notes: "",
        coachNotes: "",
        completed: true,
        completedAsPlanned: true,
        skipped: false,
        updatedAt: T1,
        segments: [
          { id: "seg-1", kind: "run" as const, label: "400m", plannedDurationSec: 90, plannedDistanceM: 400, actualDurationSec: 90, actualDistanceM: 400, status: "completed" as const, updatedAt: T1 },
          { id: "seg-2", kind: "run" as const, label: "400m", plannedDurationSec: 90, plannedDistanceM: 400, actualDurationSec: 90, actualDistanceM: 400, status: "completed" as const, updatedAt: T1 },
        ],
        efforts: [
          { id: "eff-1", plannedDistanceM: 100, plannedDurationSec: 20, plannedLoad: null, actualDistanceM: 100, actualDurationSec: 19, actualLoad: null, completed: true, updatedAt: T1 },
          { id: "eff-2", plannedDistanceM: 100, plannedDurationSec: 20, plannedLoad: null, actualDistanceM: 100, actualDurationSec: 20, actualLoad: null, completed: true, updatedAt: T1 },
        ],
        mobilityMoves: [
          { id: "mob-1", name: "90/90 Hip", prescription: "60s", updatedAt: T1 },
          { id: "mob-2", name: "Calf Stretch", prescription: "60s", updatedAt: T1 },
        ],
      },
    ],
  };

  // Local edited seg-1, eff-1, mob-1 at T2 (parent CardioEntry updatedAt = T2)
  const localState = defaultState();
  localState.workouts = [
    {
      ...baseWorkout,
      updatedAt: T2,
      cardio: [
        {
          ...baseWorkout.cardio[0],
          updatedAt: T2,
          segments: [
            { ...baseWorkout.cardio[0].segments![0], actualDurationSec: 84, updatedAt: T2 },
            baseWorkout.cardio[0].segments![1],
          ],
          efforts: [
            { ...baseWorkout.cardio[0].efforts![0], actualDurationSec: 17, updatedAt: T2 },
            baseWorkout.cardio[0].efforts![1],
          ],
          mobilityMoves: [
            { ...baseWorkout.cardio[0].mobilityMoves[0], prescription: "90s", updatedAt: T2 },
            baseWorkout.cardio[0].mobilityMoves[1],
          ],
        },
      ],
    },
  ];

  // Backup edited seg-2, eff-2, mob-2 + notes at T3 (newer parent timestamp T3 > T2)
  const backupState = defaultState();
  backupState.workouts = [
    {
      ...baseWorkout,
      updatedAt: T3,
      cardio: [
        {
          ...baseWorkout.cardio[0],
          notes: "Felt fast",
          updatedAt: T3,
          segments: [
            baseWorkout.cardio[0].segments![0],
            { ...baseWorkout.cardio[0].segments![1], actualDurationSec: 86, updatedAt: T3 },
          ],
          efforts: [
            baseWorkout.cardio[0].efforts![0],
            { ...baseWorkout.cardio[0].efforts![1], actualDurationSec: 18, updatedAt: T3 },
          ],
          mobilityMoves: [
            baseWorkout.cardio[0].mobilityMoves[0],
            { ...baseWorkout.cardio[0].mobilityMoves[1], prescription: "75s", updatedAt: T3 },
          ],
        },
      ],
    },
  ];

  const mergedA = mergeRestoredState(localState, backupState);
  assert.equal(validateLocalState(mergedA).workouts.length, 1);
  const cA = mergedA.workouts[0].cardio[0];
  assert.equal(cA.notes, "Felt fast");
  assert.equal(cA.segments?.find((s) => s.id === "seg-1")?.actualDurationSec, 84);
  assert.equal(cA.segments?.find((s) => s.id === "seg-2")?.actualDurationSec, 86);
  assert.equal(cA.efforts?.find((e) => e.id === "eff-1")?.actualDurationSec, 17);
  assert.equal(cA.efforts?.find((e) => e.id === "eff-2")?.actualDurationSec, 18);
  assert.equal(cA.mobilityMoves.find((m) => m.id === "mob-1")?.prescription, "90s");
  assert.equal(cA.mobilityMoves.find((m) => m.id === "mob-2")?.prescription, "75s");

  // Reverse direction
  const mergedB = mergeRestoredState(backupState, localState);
  const cB = mergedB.workouts[0].cardio[0];
  assert.equal(cB.segments?.find((s) => s.id === "seg-1")?.actualDurationSec, 84);
  assert.equal(cB.segments?.find((s) => s.id === "seg-2")?.actualDurationSec, 86);
  assert.equal(cB.efforts?.find((e) => e.id === "eff-1")?.actualDurationSec, 17);
  assert.equal(cB.efforts?.find((e) => e.id === "eff-2")?.actualDurationSec, 18);
  assert.equal(cB.mobilityMoves.find((m) => m.id === "mob-1")?.prescription, "90s");
  assert.equal(cB.mobilityMoves.find((m) => m.id === "mob-2")?.prescription, "75s");

  // Legacy entries without item updatedAt fall back to parent CardioEntry.updatedAt,
  // and undefined optional arrays remain undefined.
  const legacyLocal = defaultState();
  legacyLocal.workouts = [
    {
      ...baseWorkout,
      updatedAt: T1,
      cardio: [
        {
          ...baseWorkout.cardio[0],
          updatedAt: T1,
          segments: undefined,
          efforts: undefined,
          mobilityMoves: [{ id: "mob-legacy", name: "Quad", prescription: "45s" }],
        },
      ],
    },
  ];
  const legacyBackup = defaultState();
  legacyBackup.workouts = [
    {
      ...baseWorkout,
      updatedAt: T2,
      cardio: [
        {
          ...baseWorkout.cardio[0],
          updatedAt: T2,
          segments: undefined,
          efforts: undefined,
          mobilityMoves: [{ id: "mob-legacy", name: "Quad", prescription: "60s" }],
        },
      ],
    },
  ];
  const mergedLegacy = mergeRestoredState(legacyLocal, legacyBackup);
  const cLegacy = mergedLegacy.workouts[0].cardio[0];
  assert.equal(cLegacy.segments, undefined);
  assert.equal(cLegacy.efforts, undefined);
  assert.equal(cLegacy.mobilityMoves[0].prescription, "60s");
});
