# Coach Loop v160 Release Notes

**Release:** `v160`

## Fixes
- **Coach Energy Slider Redesign (`app/views/coach-view.tsx`, `app/globals.css`)**: Replaced the cramped `Unspecified` + `1–10` row with a custom-styled single-row energy slider beside `7d | 14d`. Untouched stays neutral and exports `Not provided`; touching or sliding lights up the track/thumb in the active accent color and reveals a compact numeric clear pill (`7 ×`).
- **iPhone 17 Workout Header Gap Fix (`app/shell/app-screens.tsx`, `app/globals.css`)**: Removed double-counted `env(safe-area-inset-top)` padding on `.app-main.workout-open` so `QuickActivityReview`, `WorkoutEditor`, and `HyroxWorkout` no longer show a ~59px empty gap below the fixed `.workout-header` in standalone iOS PWA mode.
