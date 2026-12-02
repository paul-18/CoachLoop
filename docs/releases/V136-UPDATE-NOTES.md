# Coach Loop v136

Loop 1 code audit & live PWA QA polish release on top of `v135`.

## Changes & Fixes

- **Restored unit-label toggle without weight conversion (`#3`)**: Added `"Change unit label to kg/lb (keep number)"` inside **Load & units for remaining sets** so athletes can fix an `lb`/`kg` unit typo without converting weight numbers.
- **Swapped-out original exercises excluded from skipped counts (`P-3`)**: Updated `workoutProgressCopy`, `FinishWorkoutDialog`, and collapsed `ExerciseEditor` cards so swapped-out original exercises show `Swapped to …` and no longer inflate `"skipped"` counters.
- **Derived completion & accurate totals after post-completion interval adds (`N-2`)**: `CardioEditor`, `GroupedActivityStepper`, `ActivityStepper.commitResolution`, and the Finish review dialog now derive completion cleanly from `activityStillOpen(activity)` and clear stale `completedAsPlanned` copies when open intervals are added.
- **Contiguous repeat-group move/duplicate/append ordering (`N-5`)**: `appendSegmentGroupIteration` now splices immediately after the target repeat group (keeping trailing cooldowns at the end), `duplicateSegmentOrGroup` inserts after the entire group, and `GroupedActivityStepper` moves ungrouped segments across contiguous blocks instead of splitting repeat iterations.
- **Activity type change sanitization (`N-1`)**: `sanitizeActivityForTypeChange` clears leftover `intervals` text on non-interval categories (`mobility`, `yoga`, `force`, etc.) and materializes completed segment/effort duration and partial completed status when converting away from intervals/efforts.
- **Mobile & iPhone 17 UI layout & toast clearance**:
  - Top toasts (`[data-sonner-toaster][data-y-position="top"]`) dynamically clear `.mobile-header`, `.workout-header` / `.rest-timer`, `.hyrox-header`, `.demo-bar`, and `.reliability-bar` via `--header-toast-top`.
  - Fixed orphaned `"More details"` layout below `"Build intervals"` note in `CardioEditor` by placing the session-total note after `.activity-details`.
  - Allowed `.exercise-card .previous-result` to wrap cleanly instead of clipping `"No previous result"` to `"No p..."`.
- **Template fidelity on duplicate names & blank manual workouts (`C-4` M27)**: `templateWorkoutDraft` now aligns source blocks positionally (no name-collision overwrite) and preserves performed actual reps when saving blank manual workouts (`plannedReps: "8"` default with no planned load) as templates.

## Verification

- `pnpm audit --prod`
- `node scripts/check-release.mjs` (TypeScript, ESLint, unit tests + `tests/v136-bugfixes.test.ts`, Vite + PWA build, deterministic SW check, Playwright WebKit + iPhone 17 E2E suite)
