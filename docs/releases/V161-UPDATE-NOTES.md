# Coach Loop v161 Release Notes

**Release:** `v161`

## Today & Momentum (Option C + P3)
- **Today Snapshot & Recent Session (`app/views/today-view.tsx`)**: Added a compact 2-tile Glance Grid below `This week` (Bodyweight + 7-day trend, and primary upcoming target event countdown) plus a `Recent session` recap card when nothing is logged yet today.
- **Unified Weekly Goal (`app/views/today-view.tsx`)**: `This week (Mon–Sun)` now displays `{daysThisWeek}/{targetDays} goal` to match the top-right streak badge.
- **Quiet Empty Templates (`app/views/today-view.tsx`)**: When no templates are saved yet, the bulky empty Templates box collapses into a compact `+ Import template` button.

## Toasts & Workout Polish (D1–D4, P1–P2, P4)
- **Top Compact Single-Pill Toasts (`components/ui/sonner.tsx`, `app/globals.css`)**: Moved toasts to `top-center` with `visibleToasts={1}` and `duration={3500}` so Undo pills never stack over the bottom of the screen, and added `toast.dismiss(toastId)` to all remaining Undo handlers (`D4`).
- **Mid-Workout Offline Status (`D1`)**: Added an inline `Offline · saved locally` status indicator inside `.workout-header` (`WorkoutEditor`, `QuickActivityReview`, and `HyroxWorkout`).
- **Deduplicated 2-Column `QuickActivityReview` (`D2`, `P4`)**: Removed the redundant inner `Log <Activity>` header, moved `Duration` and `Distance` side-by-side (`grid-cols-2`), and tightened vertical padding so the save button stays reachable with the keyboard open.
- **Workout Editor Header & Exercise Card Polish (`D3`, `P1`, `P2`)**: Made the mobile Back button icon-only, abbreviated header progress (`sets`, `WU`, `act`, `skip`) so workout titles stay readable, turned `Last 2 sessions` into a compact inline `Last: … ▸` pill, and added a `Back to simple` toggle for unlogged Circuit station steppers.
