# Coach Loop v137

Loop 2 final verification & edge-case polish release on top of `v136`.

## Changes & Fixes

- **Manual blank workout template rep fidelity (`C-4` M27)**: Fixed `templateWorkoutDraft` so logging both weight and custom reps on a blank manual set (where typing load flips `loadType` to `"weighted"` while `plannedWeight` stays `null`) preserves the logged `actualReps` instead of reverting to default `"8"`.
- **Chained swap & duplicate-name skipped exclusion (`P-3`)**: Added `swappedOriginalExerciseMap` (keyed by exercise `id`) so `A -> B -> C` swap chains map all intermediate swapped originals to their final active replacement without misclassifying duplicate exercise names.
- **`N-2` Toast Undo & History badge sync**: Prevented completion toast `Undo` from re-completing reopened `"unknown"` intervals, captured `wasCompleteBeforeAdd` cleanly on repeat-group `+`/`Add another round`/`Repeat` Undo closures, switched `HistoryWorkoutDetails` and `WorkoutEditor.updateCardio` to use `!activityStillOpen(...)`, and pointed `"Add another round"` at `addGroupIteration` for contiguous group rounds.
- **`N-1` `roundsDone` & `completedAsPlanned` sanitization**: Preserved `completed: true` when converting an in-progress `circuit` with `roundsDone > 0` to a non-round category, and cleared stale `completedAsPlanned` flags whenever structured targets/plans are stripped.

## Verification

- `pnpm audit --prod`
- `node scripts/check-release.mjs` (TypeScript, ESLint, unit tests + `tests/v137-bugfixes.test.ts`, Vite + PWA build, deterministic SW check, Playwright WebKit + iPhone 17 E2E suite)
