# Coach Loop v151 Update Notes

**Release:** `v151` (`00151`)

## Coach Preview Vertical Scroll Fix

- **Coach `Preview exact text` & Manual Copy Dialogs**: Locked `<pre>` preview containers in `app/views/coach-view.tsx`, `app/views/today-view.tsx`, and `.fitlog-example` in `app/globals.css` to vertical-only scrolling (`overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere] touch-pan-y`) so long unbroken FITLOG lines wrap cleanly without horizontal scrolling on iPhone.

## `M22` — Coach-Cue Export & FITLOG v3 Serializer

- **FITLOG v3 Serializer (`app/interchange/fitlog.ts`)**: Added `workoutToFitlogV3` and `canSerializeFitlogV3` to export strength (with supersets, warm-ups, `total`/`each`/`added`/`Bodyweight` loads), segmented activities (`REPEAT`/`SEGMENT`), mobility (`MOVE`), force (`EFFORT`), and session/exercise/activity `coachNotes` as valid round-trippable `[FITLOG:3]` text.
- **Opt-In `Coach cues` Toggle (`app/domain/training-types.ts`, `app/domain/coach-draft.ts`, `app/interchange/coach-export.ts`)**: Added `coachCues` (default `false`) to `Included in brief` so athletes can optionally include session, exercise, and activity coach cues in Coach briefs without changing default brief size.
- **CSV `coach_cues` Column (`app/interchange/training-csv.ts`)**: Added `coach_cues` to CSV exports carrying session and exercise/activity coach cues.
- **UI Copy Actions (`app/views/today-view.tsx`, `app/views/history-view.tsx`)**: Added **Copy FITLOG** to `SavedPlanPreview` and **Copy as FITLOG** to History's `⋯` menu for non-HYROX workouts.
