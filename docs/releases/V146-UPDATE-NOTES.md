# Coach Loop v146 Update Notes

**Release:** `v146` (`00146`)

## Highlights

- **Today & Streak Pill**:
  - Moved the `@media (max-width: 640px)` `.quick-grid` pill rules after the desktop base rules and set uniform pill sizing (`min-width: 82px`, compact padding) so **Grappling** and shorter activity pills match cleanly in the horizontal rail.
  - Moved the training streak link into the top-right of Today’s date header as a compact clickable fire pill (`🔥 0w · 0/5d`) that opens the Training Calendar.
- **Floating Rounded Mobile Dialogs**:
  - Updated mobile dialogs (`<=640px`) to float `10px` from the screen edges and bottom safe area with all 4 corners rounded (`border-radius: 20px`).
- **Strength Editor & Plate Keypad**:
  - Removed `−15s` and `+30s` from the Rest Timer bar (keeping the timer clock, `2px` progress line, mute toggle, and Skip).
  - Removed Gym Focus Mode (`focus-mode.tsx`) per feedback.
  - Added the live per-side plate breakdown (`.plate-bar`, colored `.plate-disc` chips, and grouped per-side text) inside `PlateKeypadSheet`.
- **Progress**:
  - Under the **Calendar** sub-tab, Training Calendar now renders first (at the top) and opens automatically when selected.
  - Added the 7-day smoothed weight figure (`{ema} {unit}` + delta) prominently beside the Bodyweight EMA sparkline.
- **Coach Tab**:
  - Added an inline quick note field right above the quick-copy controls (included in 1-tap `Copy brief`).
  - Placed **Energy (`7 | 8 | 9`)** and **Window (`7d | 14d`)** on one compact horizontal row and arranged **Detailed…**, **2–5 days**, and **Templates** in a clean 3-column pill row.
