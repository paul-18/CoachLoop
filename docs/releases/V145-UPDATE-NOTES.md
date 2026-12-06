# Coach Loop v145 Update Notes

**Release:** `v145` (`00145`)

## Highlights

- **Today & Demo Bar**:
  - Compacted the 3-action strip (`Import`, `Ask AI`, `Blank`) above the fold and moved Quick Log cards to a 1-row horizontal pill rail.
  - Compacted the Demo Mode banner to a single clean row.
  - Kept the Split Rotation card clean (`{n} blocks · {m} sets` + `Start` + `Next day`) with no exercise preview clutter.
- **Strength Editor**:
  - Added a `2px` header completion bar and a `2px` rest-timer countdown bar that moves smoothly with time.
  - Added a `<Sun /> Awake` wake-lock toggle in the workout header.
  - Softened set input borders, added `tabular-nums`, `"—"` reps placeholder, `.is-warmup` row tint, and `3px` superset left brackets while keeping `W1` set labels and RPE (`Effort · optional`) in their exact existing positions.
- **Bottom Sheets, Import & Coach**:
  - Anchored mobile dialogs (`<=640px`) as bottom sheets with sticky primary CTAs at the bottom.
  - Moved the Import destination toggle (`Workout / Schedule` | `Save as template`) to the top of the Import sheet and pinned a sticky footer on the Coach dialog.
- **Progress**:
  - Added sticky `All | Weekly | Strength | Body | Calendar` sub-tabs (defaulting to `All`), preserving every `Modify Progress` section toggle inside its matching sub-tab.
  - Added a 7-day EMA smoothed trend readout and sparkline to the Bodyweight card and unit-aware Waist history (`cm` or `in`).
- **Intervals & HYROX**:
  - Removed duplicate live HYROX action buttons, smoothed timer ticks to `250ms`, and added a live PB split delta pill.
  - Added optional Play/Pause countdown timers on timed interval segments in `ActivityStepper` and `GroupedActivityStepper`.
- **History & Settings**:
  - Auto-titled generic `"Training session"` entries from their top 1–2 blocks (display-only), added `PR` badges on collapsed cards, removed duplicate `"Save as template"` from the `⋯` menu, and replaced the 1-item header `⋯` menu with a direct `Export` button.
  - Updated `Default unit` (`lb | kg`) and `Strength coverage visual` (`Male | Female`) to segmented pill controls and unified the `Recovery copies` panel styling.

## Modular Wildcards (Easy to Reverse)

- **Wildcard 1 — Gym Focus Mode** (`app/views/focus-mode.tsx`): Opened only from Workout `⋯` (`Gym focus mode`). Remove the menu item and `GymFocusView` render block in `app/views/workout-editor.tsx` to disable.
- **Wildcard 2 — Quick Coach Brief** (`app/views/coach-view.tsx`): Inline readiness chips (`Energy 7/8/9`, `Last 7d/14d`) + 1-tap `Copy brief` alongside `Detailed brief & notes…` (no paste box).
- **Wildcard 3 — Plate Keypad** (`app/views/plate-keypad-sheet.tsx`): Opened from Set `⋯` (`Plate keypad`), leaving the Weight input untouched. Remove the Set `⋯` item and `PlateKeypadSheet` in `app/views/workout-editor.tsx` to disable.
- **Wildcard 4 — Session Receipt** (`app/views/session-receipt.tsx`): Non-blocking dismissible summary card shown at top of History after finishing a live workout. Remove `lastSessionReceipt` wiring in `app/shell/use-workout-controller.ts` and `app/shell/app-screens.tsx` to disable.
