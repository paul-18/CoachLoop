# Coach Loop v148 Update Notes

**Release:** `v148` (`00148`)

## Bug Fixes & Hardening

- **HYROX Live PB Delta, Timer Gating & Sticky Footer** (`app/views/hyrox-ui.tsx`, `app/globals.css`):
  - Fixed live PB split delta comparison to match completed prior HYROX sessions of the same division/mode/segments sorted by fastest total time (true PB) instead of returning `[]` while live segments are unfinished.
  - Gated the `250ms` interval to active running sessions only.
  - Made `.hyrox-controls` opaque (`#141612`) so `End session early` / `Discard session` text never bleeds behind the sticky footer.
- **Rest Timer Progress Bar** (`app/views/workout-editor.tsx`):
  - Fixed `lastRestDeadlineRef` check ordering so starting a shorter timer (e.g. `30s` or `60s` after `90s` or `180s`) resets `restTotalSec` cleanly and starts at `100%`.
- **Plate Keypad** (`app/views/workout-editor.tsx`, `app/views/plate-keypad-sheet.tsx`):
  - Wired Settings `barWeightLb` / `barWeightKg` into `PlateKeypadSheet` instead of hardcoded `45`/`20`.
  - Restricted the `"Plate keypad"` Set `⋯` action to `weighted` + `total` sets, and added `"Below bar weight"` copy when `total < barWeight`.
- **iOS Safari Foreground Resume (`useLocalEditorLease`)** (`app/pwa/use-local-editor-lease.ts`):
  - Silently reacquires the Web Lock on foreground return after `pagehide` when already `"owner"`, avoiding full-app unmount flashes that wiped open modals or Demo sessions.
- **Session Receipt, Demo & Reset Isolation** (`app/shell/use-workout-controller.ts`, `app/shell/app-screens.tsx`, `app/views/today-view.tsx`, `app/persistence/use-training-persistence.ts`):
  - Excluded Demo finishes from `lastSessionReceipt` and cleared it on Demo exit, workout delete, backup restore, and `resetAll`.
  - Guarded Today’s bodyweight nudge with `!demoActive` so dismissing in Demo cannot write to `localStorage`, and cleared `coach-loop-rest-*` keys during `resetAll`.
- **Coach Quick Brief & FITLOG Parser** (`app/views/coach-view.tsx`, `app/interchange/coach-export.ts`, `app/interchange/fitlog.ts`):
  - Routed the Coach tab quick note to `emphasis` (`ATHLETE NOTE`) instead of overwriting `REQUEST`, respected new-user `mode`, keyed `CoachView` on `demoActive`, and trimmed `options.request`.
  - Fixed `parseFitlogSegmented` so `[FITLOG:2]`/`[FITLOG:3]` mentions in trailing AI prose after `[/FITLOG]` no longer trigger an unsupported-version error.
- **Progress, Waist, Interval Timer, History & Today** (`app/domain/progress-trends.ts`, `app/views/progress-view.tsx`, `app/views/training-review.tsx`, `app/views/workout-editor.tsx`, `app/views/history-view.tsx`, `app/views/today-view.tsx`):
  - Fixed `bodyweightTrendSeries` `delta7d` to compare against 7 calendar days ago and deduplicate same-day entries.
  - Fixed `calendarRequest` effect deps + `calendarForced` reset in `ProgressView`, and added an empty-tab hint when a sub-tab’s sections are all hidden.
  - Converted `WaistTracking` summary & delta to match `in`/`cm` unit selection.
  - Switched `IntervalCountdownButton` to wall-clock deadlines with `soundEnabled` support and no side effects inside state updaters.
  - Memoized History PR badge computation, excluded fully-skipped workouts from Today’s weekly glance strip, and removed the extra `16px` mobile bottom padding override on `p-0` dialogs.
