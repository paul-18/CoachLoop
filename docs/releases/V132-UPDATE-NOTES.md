# Coach Loop v132 Update Notes

Released: 2026-11-30 (`app/app-release.ts` = `v132`)

Every correctness fix, QoL change, and interval redesign item is numbered below so any item can be reviewed or selectively reverted by number.

## Correctness Fixes (`F-1`–`F-6`)

- **F-1 — Clean discard-to-planned return** (`app/domain/training-types.ts`, `app/domain/workout-transitions.ts`, `app/shell/use-workout-controller.ts`, `app/views/workout-editor.tsx`): Discarding an active session started from a saved plan cleanly restores it to `status: "planned"` with its `originPlannedDate` and zero tombstone in `deletedWorkoutIds`.
- **F-2 — Activity type change sanitization** (`app/domain/activity-logging.ts`, `app/views/workout-editor.tsx`): Switching an activity's `activityType` clears incompatible fields (`efforts`, `segments`, `roundsDone`, `mobilityMoves`, `ruckLoad`, `speedKmh`, `pace`).
- **F-3 — Metres formatting below 1 km** (`app/domain/activity-segments.ts`, `app/views/history-view.tsx`): Swim, row, and sub-1000 m segment distances display in metres (`m`) rather than fractional kilometres.
- **F-4 — History Distance tile guard** (`app/views/history-view.tsx`): Excludes `water_polo` and `circuit` activities from Distance summary tiles alongside non-distance categories.
- **F-5 — Rowing pace placeholder** (`app/views/workout-editor.tsx`): Rowing activities display `"e.g. 2:00/500 m"` instead of running pace.
- **F-6 — Working-set + warm-up progress phrasing** (`app/domain/completion.ts`): Shows `"X/Y working · Z warm-up"` when warm-up and working sets coexist so `"0/3 sets"` is never ambiguous.

## Quality-of-Life Changes (`QoL #1`–`#25`)

- **QoL #1 — Collapsed exercise card progress summary**: Shows compact progress beside exercise title cleanly without crowding headers.
- **QoL #2 — Always-visible exercise header controls**: Consistent icon sizing & right-aligned layout without clipped names on narrow phones.
- **QoL #3 — Always-visible per-set `⋯` menu & unified unit toggle**: Every set row displays its `⋯` button and combines `"Switch unit to kg/lb"` cleanly.
- **QoL #4 — Quick-log all 14 options & direct plan actions**: Enabled `hike`, `row`, and `force` quick-log buttons (`app/views/quick-log-buttons.tsx`) and direct `Start` / `Preview` / `Skip` / `Remove` buttons on `.plan-card`.
- **QoL #5 — 15-type `Add activity` picker modal** (`app/views/workout-editor.tsx`): Replaced blind `"other"` creation with a structured 15-type picker Dialog.
- **QoL #6 — Clean `WorkoutEditor` header chrome**: Removed header save-state jitter (`Saved` chip hidden unless demo/saving/error).
- **QoL #7 — Configurable default weight steps & `+30s` rest button** (`app/views/settings-view.tsx`, `app/views/workout-editor.tsx`): Added `Default weight step (lb/kg)` in Settings and `+30s` rest button in the live rest bar; moved exercise Load & Unit options out of inline pills into the exercise Options dialog.
- **QoL #8 — `Fill remaining` & `+{step}` quick-fill buttons**: Added one-tap set fill and progressive increment buttons below each exercise table.
- **QoL #9 — Streamlined Finish & Options dialogs**: Removed duplicate `Finish workout` entry from header `Workout options`, removed duplicate-exercise warning sentence from Finish confirmation, collapsed `Changed from plan` details, and removed `Review unfinished work`.
- **QoL #10 — Zero-noise action toasts**: Removed redundant narration toasts (`Moved up/down`, `Workout saved for later`, `Saved N templates`, `Split rotation updated`, `Skipped ...`, `Plan moved to...`).
- **QoL #11 — Unified **Best lifts** card & 4 clean Progress defaults** (`app/domain/display-preferences.ts`, `app/views/progress-view.tsx`, `app/views/training-review.tsx`): Default Progress tabs set to Weekly / Coverage / Bodyweight / Trends; merged Strength profile + Records + Bodyweight ratios into unified **Best lifts** (`42d` / `All` toggle, ratio + `× BW` + expandable `All lifts`); removed best-lifts tiles from `MonthlyReview` HTML.
- **QoL #12 — Auto-preview FITLOG import**: Removed up-front 3-tab selector & mandatory `Review import` click; auto-parses pasted blocks immediately with bottom 2-option destination toggle (`Workout / Schedule` vs `Save as template`), compact safe example trigger, and informational warnings without a blocking checkbox gate.
- **QoL #13 — Smarter Coach brief defaults & remembered setup**: Persists `equipment` & `timeAvailable` in `CoachCheckIn`; preserves `days` when starting a new chat; auto-marks sent on Copy; consolidates `Focus` & secondary options behind `More options`.
- **QoL #14 — Templates rename & inline Split rotation**: Renamed `Routine library` to `Templates`, replaced `Skip day` with `Next day`, moved `Queue` out of `.split-next-card`, and added inline `In split` + `↑`/`↓` controls per template card.
- **QoL #15 — Single merged Today nudge slot**: Merged backup and bodyweight reminders into a single contextual slot below `.action-grid`.
- **QoL #16 — One-tap `Save as template` everywhere**: Added visible `Save as template` button on completed History cards and inside the Finish workout dialog.
- **QoL #17 — Calendar sessions open in History**: Removed `DailyReview` from History; made Progress calendar day-detail sessions clickable buttons jumping directly to that session in History.
- **QoL #18 — Explicit labeled actions on Planned workouts**: Added clear `Start`, `Preview`, and `Skip` labels on `.plan-card`.
- **QoL #19 — Compact `+ Note` session disclosure**: Shortened `"Add your session notes"` to `"Note"`.
- **QoL #20 — Bike `Speed (km/h)` tracking & export**: Added `speedKmh` input on bike cards, reset on repeat/replan, and exported in coach text.
- **QoL #21 — Inline editable Mobility moves**: Replaced read-only Mobility move text with structured inline Move + Prescription + Add/Remove controls (no duplicate Routine textarea).
- **QoL #22 — Circuit builder & swim/circuit auto-complete**: Added `Build circuit stations` trigger, aligned `Tap Done when finished` helper copy, and auto-completed swim & circuit when every station/set is done.
- **QoL #23 — Keyboard-friendly rename & `m:ss` input polish**: Pressing `Enter` blurs & commits exercise/activity names cleanly.
- **QoL #24 — Removed starter clutter**: Removed static `APP_RELEASE` badge (retained active Update chip) and `.starter-goals` card from Today.
- **QoL #25 — Concise microcopy audit**: Trimmed verbose instructional prose across Settings backup, Progress coverage/comparisons, Coach view, History segment mismatch, and starter notes while retaining all data-integrity guarantees.

## Merged Interval Redesign (`Interval #1`–`#8`)

- **Interval #1 (`§3.1`) — Plan ready builder**: Parses plain interval strings (`"4 x (3 min run / 1 min walk)"`) into editable segments via `Build intervals` (`parsePlanTextToSegments`), keeping a live summarized plan line (`summarizeSegmentsToPlanLine`).
- **Interval #2 (`§3.2`) — Phase color left rails**: Warm-up (amber), Work (lime), Rest (slate), Cool-down (sky) color rails (`segmentPhase` + `.interval-rail-*`) across current & row cards.
- **Interval #3 (`§3.3`) — Always-visible row list (no `Show all` hiding)**: Shows all intervals inline cleanly with `m:ss` + metres controls.
- **Interval #4 (`§3.4`) — Inline editor + `−15s`/`+15s` & quick-preset chips**: Tap any interval row to adjust time (`IntervalTimeInput`), distance (`m`), quick chips (`1:00`, `2:00`, `3:00`, `400m`, `1km`), or `"Did different?"` while keeping completed rows measured.
- **Interval #5 (`§3.5`) — Row `[⋯]` actions**: Duplicate, Move up, Move down (`moveSegmentOrGroup` / `duplicateSegmentOrGroup`), Edit label, Skip interval, Undo confirmation, Remove + Undo toast.
- **Interval #6 (`§3.6`) — Auto-complete on final resolution**: Resolving the last unknown interval via `Done` or `Complete all remaining as prescribed` auto-completes the activity and offers an Undo toast that restores statuses & reopens.
- **Interval #7 (`§3.7`) — Collapsed Repeat Group Card**: Repeat blocks render inside `.interval-group-card` showing first 2 rows + `… N more`, header `×N` badge, `−` / `+` round stepper (`addGroupIteration`, `removeLastUncompletedGroupIteration` locking completed rounds), and tap-header pattern editor (`updateGroupUncompletedPattern`) scoped strictly to uncompleted rounds.
- **Interval #8 (`§3.8`) — Unified bottom `+ Add` bar**: Always-ready `[Run | Walk | Rest | Other]` chips + `[Time m:ss] [Metres] [+ Add]` row at the bottom of `ActivityStepper`.
