# Coach Loop v157 Release Notes

**Release:** `v157`

## Fixes & Refinements
- **Quick-Activity Review (`QuickActivityReview`)**: Wrapped content in `.workout-main` and wired `demoMode` (`.in-demo`) so fixed headers never cover the activity title; added `1–10` Effort validation, empty-save blocking with inline `role="alert"`, and direct `onFinish` saving without a premature `onUpdate`.
- **Today Weekly Summary Card**: Moved below Quick log and above Templates, removed `Last: <activity name>`, and upgraded to a full-width `This week (Mon–Sun)` card with 7 `M T W T F S S` day pills.
- **FITLOG Format Rules Toggle**: Exposed `"Include FITLOG format rules"` inside `Included in brief` across all brief modes (`new`, `continue`, `templates`) in both Coach tab and Coach dialog.
- **Per-Exercise Comparison (`exerciseComparisons`)**: Separated `Previous` (`sessions[sessions.length - 2]`) from `Latest` (`sessions[sessions.length - 1]`) and `Best` so multi-session lifts no longer duplicate `Latest` under `Previous`.
