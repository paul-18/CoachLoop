# Coach Loop v139 update notes

Pass 2 exhaustive audit & live iPhone 17 (`402×874`) polish release, verifying `v138` live and fixing remaining edge-case regressions found in Pass 2 code review and live browser QA.

## Fixes in v139

- **Custom (`Other activity`) logging style switching**: `activityLoggingStyle` now respects `Single` / `Intervals` when switching back from blank `Efforts` (clearing empty default effort rows on exit, while preserving logged/planned effort data with a helpful notice if efforts already contain entries).
- **Dual-metric preservation across bulk interval/round completion**: Added `preserveUneditedDualMetrics` at UI completion call sites (`Done round`, `Done: rest of these rounds/sets`, `Done: all intervals/sets/rounds`) so unedited planned durations or distances on modified dual-target segments stay recorded without violating `v109` domain helper invariants.
- **Segment/round removal Undo fidelity**: Removal closures for ungrouped segments/intervals and trailing group rounds snapshot `actualDurationMin`, `actualDistanceKm`, and `completedAsPlanned` before auto-completion and restore them cleanly on **Undo**.
- **`A -> B -> A` swap chain cleanup**: `swappedOriginalExerciseMap` and `collapseTemporaryGymSwaps` now collapse swap reversions back to the original exercise name, eliminating phantom skipped-set counts and duplicate exercise blocks in Repeat / Template drafts.
- **History empty-edit snapshot guard across all exits**: Moved the empty-edit restore check (`editedWorkoutSnapshotRef`) into `closeEditor()` and added `skipHistoryRestore` on Demo transitions and completed saves so desktop sidebar / tab navigation cannot bypass empty-workout restoration.
- **Demo Mode `ProgressView` `localStorage` isolation**: Fixed `ProgressView` so exiting Demo Mode while on the Progress tab resets preference load state and never overwrites the user's saved `coach-loop-progress` chart settings.
- **Best lifts / All lifts floating-point rounding**: Formatted converted display weights in `strengthProfile` and `strengthRecords` to 2 decimal places (`140.4999 lb` → `140.5 lb`).
- **Opaque Sonner toast styling & minor polish**: Styled top toast notifications with solid `#1c1f1b` surface and border so underlying Today banners never bleed through; fixed Finish-dialog `WorkoutDateDialog` return focus; made Today's Templates-header `Split rotation` button available in Demo Mode matching Split `Edit`.
- **CI E2E coverage**: Added `e2e/v138-iphone17-deep.spec.ts` to `playwright.config.ts` (`webkit-iphone17`) with Pass 2 Custom chip round-trip and Progress `localStorage` isolation assertions.

## Verification

- `pnpm audit --prod`: 0 vulnerabilities
- `node scripts/check-release.mjs`: all 7 release gate stages green (`tsc`, `eslint`, unit tests, production build, deterministic PWA `00139:`, PWA behavior checks, and WebKit smoke including `v138-iphone17-deep.spec.ts`).
