# Coach Loop v135 Update Notes — Combined Analysis Implementation

Implements the 12 prioritized fixes (`CoachLoop-v134-Combined-Analysis-2026-12-01.md`) plus verified second-tier parser, interval, persistence, validation, and UI refinements.

## Key Fixes Included in v135

- **`N-1` — Progress Activity Category Sanitization**: `changeActivityType` (`app/shell/use-progress-actions.ts`) now calls `sanitizeActivityForTypeChange` so reclassifying completed activities clears incompatible fields (`efforts`, `segments`, `ruckLoad`, `speedKmh`, `pace`, `elevationM`, distance).
- **HYROX Discard-to-Plan Reset**: `discardOrRestoreWorkoutState` (`app/domain/workout-transitions.ts`) resets `hyrox` timers (`runningSince`, `segmentElapsedMs`), flags (`started`, `paused`, `endedEarly`), and splits when returning a started HYROX plan to `Today`.
- **`P-1` — Removed "Fill remaining"**: Removed `Fill remaining` from `ExerciseEditor`, retaining `+ Add set` and `+{step}`.
- **`P-2` — Compact Mobility Routine Rows**: Restored compact divider list inputs (`.mobility-editor-list`) with tight row padding and compact `.mobility-list` display styling.
- **`P-3` — Demoted Finish Dialog "Save as template"**: Styled `Save as template` inside `FinishWorkoutDialog` as a subtle inline ghost link above the primary footer.
- **`C-4` (M27) — Template Prescription Fidelity**: `templateWorkoutDraft` (`app/domain/workout-copy.ts`) preserves planned targets (stopping single-day weight/rep actuals from drifting saved templates) and only falls back to performed actuals when an item had no planned prescription.
- **`C-1` (R-1) — Visible Back Button Labels**: Restored visible compact `Back` / `History` labels (`Back to today` / `Back to History` on wider screens) in both `WorkoutEditor` and `HyroxWorkout`.
- **`C-2` (B-131-1) — Coach Templates 14-Day Log**: `CoachDialog` and `buildCoachPrompt` enforce a 14-day window (`LAST 14 DAYS`) when `Include recent 14-day training log` is enabled.
- **`N-2` + `N-4` — Interval Completion Integrity & Legacy Migration**: Adding an interval/round to an already-completed activity no longer forces `completed: false`; added real pre-v132 flat `segments[]` migration test (`tests/v135-analysis-fixes.test.ts`).
- **`N-3` — Frozen Logged Rounds & Typed Actuals**: `updateGroupUncompletedPattern` protects typed-but-unconfirmed actuals (`segmentHasTypedActual`), and per-row `Remove` is restricted from logged/typed segments and repeat groups.
- **`C-3` + `C-5` + `L-m6` — History Edit Guard, Past-Date Start & Tab Highlight**: Blocked `editWorkout` while an active workout is running, preserved `view === "history"` during History edits so the History tab stays highlighted, and preserved past planned dates on `startPlannedWorkout`.
- **`N-5` — Swim & Circuit Grouped Stepper Parity**: Added `×N` round stepper (`−`/`+` with logged-round floor), `Duplicate`, and `Move up`/`Move down` in `GroupedActivityStepper`.
- **Second-Tier Improvements**: FITLOG `WARM-UP`/`WARM_UP`, `INTERVALS` + `MOVE` non-clobbering, explicit `TYPE` priority, specific `WORKOUT` date-arity errors, trailing cue tolerance in `parsePlanTextToSegments`, pattern header `±15s` + presets + original plan subtitle, `#3` `"Change unit label to kg/lb (keep number)"`, swap-excluded `skippedSets`, `"e.g. 180"` / `"(last 30d)"` Progress copy, removed dead `DailyReview` export, `0.6875rem` weekly day letters, Zod `shortText`/`noteText` `.max()` bounds, and queued `setState` updates during async commits.
