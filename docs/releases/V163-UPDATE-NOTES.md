# Coach Loop v163 — Release Notes

Coach Loop `v163` is a 3-wave hardening release addressing data integrity, analytics/interchange accuracy, performance, iOS mobile ergonomics, and accessibility.

## Wave 1 — Data Integrity, Tombstones & Persistence Safety
- **Tombstone sync & Undo protection:** Added `deletedBodyweightIds`, `deletedSegmentIds`, `deletedEffortIds`, and `deletedMobilityMoveIds` tombstones with merge filtering and `recoverDeleted` re-IDing. Guarded Waist Undo against clobbering newer same-day entries and demoted restored active workouts on `deleteWorkout` Undo if another workout is already active.
- **Storage epoch & session cleanup:** Added a `storageEpoch` guard on `saveSnapshot`/`writeSnapshotOnce` (incremented on `resetTrainingData`) and swept `sessionStorage` + `localStorage` on full reset and replace-restore.
- **Editor lease & lifecycle:** Transitioned `useLocalEditorLease` to `"checking"` on `pagehide` and `onResume` until reacquired; dismissed stale toasts on editor unmount; used ID-based Undo for `Duplicate interval`.
- **Unit conversion & copy fidelity:** Added `roundConvertedWeight`, preserved `completedAsPlanned` on pure unit switches, and regenerated `mobilityMoves[].id` and `segment.groupId` in `repeatWorkoutDraft`/`replanWorkoutDraft`.

## Wave 2 — Weekly Summary, Coverage, HYROX, FITLOG & Coach Briefs
- **Unified weekly summary & compliance:** Capped `weekly-summary` at `today`, used `hasTrainingEvidence`, excluded `w.hyrox` from `runKm`, guarded warm-up-only circuits and skipped unmapped coverage, preserved `startedFromPlan`, and excluded swapped-out skipped sets from compliance.
- **Receipts, HYROX & PRs:** Fixed `SessionReceiptCard` for partial structured cardio and bodyweight-only workouts, excluded unfinished `segmentElapsedMs` when `endedEarly`, capped Epley e1RM to `1–10` reps in `exerciseComparisons`, and added added-weight bodyweight PR support.
- **FITLOG v3 & CSV export:** Switched `extractFitlogBlocks` to a linear scanner, line-anchored `[FITLOG:1]`, enforced the `100`-set cap at parse time, excluded skipped/swapped sets and chunked `REPEAT<=50` in `workoutToFitlogV3`, added `RUCKLOAD` on effort rucks, and fixed `w.notes`, `speed_kmh`, and HYROX `duration_min` in CSV export.
- **Coach briefs:** Cleared `since`/`sinceAt` on quick briefs, omitted profile in template `continue` mode, gated `ACTIVE SESSION` when all sections are off, preserved draft mode/options in `clearCoachDraft`, and called `onRemember` only after successful non-template copy.

## Wave 3 — History PR Performance, Lazy HYROX Split, iOS Ergonomics & Accessibility
- **Performance & bundle splitting:** Added `allWorkoutPersonalRecordIds(state)` for History PR badges, lazy-loaded `HyroxSetup` and `HyroxResults` (resetting setup state when closed), memoized `strengthProfile` in Progress, wrapped `openImport` in `useCallback`, and removed unused `next-themes` and `@musclemap/core` dependencies.
- **iOS mobile ergonomics & a11y:** Enforced `16px` (`text-base`) inputs and `>= 44px` (`min-h-11`) touch targets on Mobility inputs, custom rest, session notes, Import textarea, History Export, `.today-streak-link`, and `.coverage-details-drawer > summary`; fixed `H1`/`H3` heading hierarchy on Today/EmptyPanel; added `role="tablist"` keyboard navigation and `role="tabpanel"` in Progress; guarded `SkipWorkoutDialog` with `!saving`.
- **Documentation:** Condensed `README.md`'s `## Updates` section so the repository homepage stays concise while preserving release notes in `docs/releases/` and `CHANGELOG.md`.
