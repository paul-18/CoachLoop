# Coach Loop v133 Update Notes — Loop 1 Bug Fixes

This patch release fixes 19 code, parser, UI/layout, and export defects uncovered during Loop 1 (independent code audit + live `390×844` WebKit PWA QA against `v132`).

## Fixes Included in v133

- **Template & Draft Isolation (`C1`)**: `repeatWorkoutDraft` and `replanWorkoutDraft` clear `startedFromPlan` and `originPlannedDate`; `templateWorkoutDraft` captures newly logged active-session edits cleanly.
- **Activity Type Sanitization (`C2`)**: Changing an activity to `circuit` retains `"routine"` style (preserving rounds/notes); changing to `force` clears incompatible `segments`.
- **Interval Time Editing & Completed Undo (`C3`, `C4`, `C6`, `C7`)**:
  - `IntervalTimeInput` commits cleanly on blur/`Enter` instead of overwriting bare digits mid-keystroke.
  - `Plan (m:ss)` always updates `plannedDurationSec`; clearing `Did different?` restores `"completed"` (`As prescribed`).
  - Repeat-group pattern editor reads the first uncompleted round instead of a frozen completed Round 1.
  - Undoing/reopening any completed step or canceling a `+` round restores `completed` accurately.
- **Interval Group Reordering Guard (`C5`)**: Per-row Move/Duplicate controls operate cleanly on ungrouped blocks only without escaping collapsed repeat cards.
- **Plain-Text Interval Parser & Recovery Rail (`C8`, `B2`)**: Correctly splits comma-separated repeat groups (`4 × (3 min run, 1 min walk)`), preserves pace tokens (`4:30/km`) without misreading them as durations, rejects single-summary slashes (`5 km / 30 min`) and mid-string `AMRAP`/`EMOM` lines, and colors recovery walks inside run intervals with the slate rest rail.
- **Smart Set Stepping (`C9`)**: `+{step}` keeps `bodyweight` sets untouched and aligns step units with matching working sets.
- **Coach Brief Dialog Stability (`C10`)**: Saving check-in fields (`Clear today's fields` / `Mark sent`) no longer resets the selected single/multi/template plan tab while open.
- **Mobile Today Cards & Calendar/Dialog UI (`B1`, `B5`, `B7`, `C12`)**:
  - `Templates` cards split into a full-width launch header + wrapped bottom action row so `Start` never overlaps `Preview` or squishes template titles at `390px`.
  - Fixed `391px` `1px` body overflow, double `<select>` arrows in WebKit, opaque dropdown menu surface, sticky `Finish workout` footer visibility at `844px`, `"an overhead press"` grammar, `Split rotation` eyebrow layout, full-row `"Session total..."` text in cardio basics, and balanced 2-column `.import-mode-tabs`.
- **Bike Speed & Unlogged Interval History (`C11`, `B3`, `B6`)**: Bike `speedKmh` renders in History (`Avg speed`), `.txt` export, and CSV (`speed_kmh`); `HistoryView` reliably scrolls to calendar-requested workouts even when already expanded; `FinishWorkoutDialog` reports unfinished cardio activities accurately instead of claiming everything is complete.
