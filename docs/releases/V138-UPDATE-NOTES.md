# Coach Loop v138

Pass 1 comprehensive bug audit, live `402×874` iPhone 17 PWA overhaul, Demo Mode showcase upgrade, and actionable Training Calendar update on top of `v137`.

## Key Changes & Fixes

- **Workout Lifecycle & Data Integrity**:
  - Fixed unplanned HYROX and FITLOG sessions returning to Today's planned queue on Discard instead of deleting (`startWorkoutState` sets `startedFromPlan: true` only when started from `"planned"`).
  - Cleared session/exercise/set/activity `notes`, `sessionRpe`, and swapped replacement blocks on Discard-to-plan (`discardOrRestoreWorkoutState`).
  - Added pre-edit snapshot protection when editing History workouts (`Back to History` restores the original session if all logged sets/activities were deleted).
  - Cleared `skipped: false` whenever completing an activity via Done, intervals, or efforts, and added a visible **Skipped** badge and **Restore** control on skipped activities.
  - Cleared `roundsDone` when switching Circuit → Grappling while keeping `completed: true` (`hadCompletedWork`), and filtered swapped-out original exercise IDs in `supersetGroupExercises`/`supersetLabels`.
- **Swaps, Activities, Intervals & HYROX**:
  - Preserved weight entry on Weighted Dips substitutions (`weightMode: "added"`), cleared swap metadata on `A → B → A` reversions, and honored `plan_change` vs. `gym_busy` in `collapseTemporaryGymSwaps`.
  - Fixed Custom (`other`) activity `Single` / `Intervals` / `Efforts` chips to stay mutually exclusive cleanly.
  - Recomputed FORCE `efforts` completion when adding or removing efforts and carried planned metrics on `markTypedActivitiesComplete`.
  - Applied `preserveUneditedDualMetric` on manually modified dual-metric intervals, allowed matching planned `m:ss` when `actualDistanceM` changed, fixed `addGroupIteration` to clone editable uncompleted rounds, reset as-prescribed segments when uncompleting, added Circuit single stepper / pluralization / unit-count toast / visible `+ Add station` / no-editable-round note, rejected invalid `quickTime`, fixed `Show fewer` when a row was expanded, and switched interval Undo to exact delta-undo.
  - Fixed `updateHyrox(..., "undo")` pause state when undoing a finished session, awaited storage commit before closing `HyroxSetup`, added field bounds/labels, compacted `Awake`, and supported changing workout dates in active & History HYROX.
- **Units, Rest Timer & Interchange**:
  - Cleared weights when switching remaining sets to **Load not recorded**, rounded `lb ↔ kg` conversions to 2 decimal places, disabled remaining-set controls when all sets are finished, and guarded `DecimalInput` rest inputs against null wipes mid-typing.
  - Added `−15s` to `RestTimer`, preserved `restFrom` when adjusting rest, guarded Demo rest storage, and displayed Swim/Row `m` on `Done`.
  - Supported `EFFORT`-only FITLOG v3 activities without explicit `MODE`, sanitized category changes in Import Preview, stabilized `keepImportedDate`, omitted `NOT COMPLETED` on planned Coach exports, printed `"Weight unrecorded"` and Swim/Row metres in History exports, and fixed `CoachDialog` mode preservation and toggleable `since` filtering.
- **Demo Mode, Progress, Calendar, Settings & iPhone 17 Layout**:
  - Overhauled Demo Mode (`buildDemoState()`) to showcase 10 Progress sections, Deadlift, warm-ups/RPE, per-hand DB, superset, busy-gym swap, interval run, circuit, ruck, mobility, Sled/FORCE, completed HYROX, skipped & planned workouts, 3 templates + active split rotation, bodyweight/waist logs, benchmarks, and events — with fixed numeric RPE (`effort`) and zero `Math.random()`, plus interactive Demo editing for templates, split rotation, Copy, and Delete without touching device storage.
  - Upgraded Training Calendar with Planned/Active/Skipped/Strength/Cardio markers, inline **Today** jump, and actionable `+ Log workout` (backdated) & `+ Log bodyweight` day buttons.
  - Fixed Waist edit-date deduplication, Monthly Review pluralization/waist months/records table, Benchmark date reset on Update, Conflict free-text resolution fallback, Settings Demo backup verification disable, `ResizeObserver` `rAF` debouncing (`0` console errors), Demo header double safe-area insets, `.hyrox-controls` bottom ghost gap, and eliminated horizontal overflow (`0px` on `402×874` across every view).

## Verification

- `pnpm audit --prod`
- `node scripts/check-release.mjs` (TypeScript, ESLint, unit tests including `tests/v138-deep-fixes.test.ts`, Vite + PWA build, deterministic SW check, Playwright WebKit + `e2e/v138-iphone17-deep.spec.ts`)
