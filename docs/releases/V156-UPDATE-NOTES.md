# Coach Loop v156 Release Notes

**Release:** `v156`

## Phase 3 Features & Polish
- **Dedicated Quick-Activity Review (`QuickActivityReview`)**: Tapping a simple quick-log sport on Today opens a focused single-activity review screen with 1 final `Save <activity>` CTA plus `"Open full editor"`.
- **Weekly Progress Opening View (`WeeklyComparisonCard`)**: Compares this Mon–Sun week vs. prior week (days trained, sessions, run distance, strength sets, soccer minutes) with zero invented readiness scores.
- **Per-Exercise Comparison (`exerciseComparisons`)**: Previous / Best / 42d Trend inside `Best lifts` with strict Barbell vs. Dumbbell (`each`) vs. Bodyweight separation.
- **Neutral Compliance Summaries (`workoutComplianceSummary`)**: Calm History badges (`As prescribed`, factual set/activity counts, and `1st session` / `2nd session` two-a-day ordinals) with zero red-failure framing.
- **Compact Follow-Up Coach Brief**: Optional `"Include FITLOG format rules"` toggle in `Continue` mode to omit repeated syntax boilerplate.
- **Code-Split Verification**: `scripts/check-pwa.mjs` verifies `workout-editor` and `hyrox-ui` chunks remain lazy-loaded out of `index-*.js`.
- **Today Mon–Sun Dots**: Subtle 7-day `M–S` dot strip inside Today's weekly summary button.
