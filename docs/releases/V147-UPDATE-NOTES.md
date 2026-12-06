# Coach Loop v147 Update Notes

**Release:** `v147` (`00147`)

## Fixes & Polish

- **Coach Tab Layout Fix & 3-Tile Brief Strip**:
  - Scoped `.coach-action-row > button` in `app/globals.css` so inner **Energy (`7 | 8 | 9`)** and **Window (`7d | 14d`)** pill buttons no longer stretch to `100%` width and overlap on mobile.
  - Replaced plain text labels on the 3-column brief row with icon + title + short subtitle tiles: **Full brief** (`Custom notes`), **Multi-day** (`2–5 workouts`), and **Templates** (`Reusable split`).
- **Today Header & Weekly Glance**:
  - Replaced the raw fire emoji in Today’s streak pill with a lucide `<Flame />` vector icon matching the rest of the app, and only display the flame + week count when `streak.weeks >= 1` (`0/5d` when building week 1).
  - Added a clickable **"This week" glance strip** on Today showing completed sessions this week and your latest completed workout.
- **Plate Keypad Mobile Fit**:
  - Added `min-w-0 px-1` to the Plate Keypad button grids (`+10/+20/+50/+90`, `−5/+5/Bar`) and enabled horizontal scrolling on the live per-side `.plate-visualizer` bar so heavy loads fit cleanly inside `390–402px` dialogs without clipping.
