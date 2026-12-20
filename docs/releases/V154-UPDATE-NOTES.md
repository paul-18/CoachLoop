# Coach Loop v154 Release Notes

**Release:** `v154`  
**Scope:** 3-Audit Master Spec — Phase 1 (Correctness & Data-Trust, Steps 1–19) + Phase 2 (Daily Usability, Gym Ergonomics & Layout, Steps 20–29).

## Phase 1 — Correctness & Data-Trust (Steps 1–19)

1. **Progress Calendar Default**: Selecting the `Calendar` tab renders the calendar grid directly on fresh logs without requiring `Modify Progress`.
2. **CoachDialog `Included in brief` Toggles**: Persisted `includeSections` in `CoachDialog` so checkboxes, live preview, and copied text stay in sync across `single`, `multi_day`, and `templates`.
3. **`futureSchedule` Gate**: Future-dated `SAVED PLANS — NOT YET COMPLETED` are excluded whenever `sections.futureSchedule` is off.
4. **3-State Coach Energy & Clear Draft**: `energy`, `sleep`, `soreness`, `restrictions`, and `schedule` distinguish inherit (`""`/`undefined`), explicitly cleared/unspecified (`null`), and set values.
5. **Midnight Draft Expiry**: `normalizeCoachDraftForDay` expires daily readiness fields on local date rollover while keeping `equipment` and `timeAvailable`.
6. **Reset & Replace-Restore Cleanup**: Clears `coach-loop-coach-draft` and `coach-loop-position-*` keys after reset or complete replacement restore.
7. **Quick `Copy brief` Sync**: Stamps `lastCoachBriefAt`, remembers check-in, and advances active `since`/`sinceAt` cutoff on copy.
8. **Multi-Day & Template Profile Copy**: Removes single-session contradictions in default coach profiles for multi-day and template briefs.
9. **Hybrid `SessionReceiptCard`**: Displays completed cardio when strength is skipped and surfaces cardio alongside strength in mixed sessions.
10. **Deterministic Latest-Session Selector**: Shared `sortCompletedWorkoutsNewestFirst` / `latestCompletedWorkout` across Today surfaces, excluding fully-skipped sessions.
11. **Local-Day Backup Reminder**: `isoToLocalDay` converts ISO `lastBackupAt` timestamps to local calendar days while preserving bare `YYYY-MM-DD` strings.
12. **Item-Level Cardio Restore-Merge**: Optional `updatedAt?: string` on `ActivitySegment`, `ActivityEffort`, and `MobilityMove`, stamped on edit and merged by `id` in `mergeCardio`.
13. **Warm-Up Counts**: Header and finish review report `done/total warm-up done`.
14. **FITLOG v3 Serializer Honesty**: Prefers actuals on completed workouts, stops fabricating `"1"` reps or unrecorded load, and preserves cardio `intensity`, `ruckLoad`, `duration`, and `distance`.
15. **Weekly Empty States & Zero-Distance Honesty**: Distinguishes no cards selected, no training, and unmatched training (naming logged types); avoids `"0 km"` on no-distance runs.
16. **Live Offline Listener & Pill**: `useOfflineStatus` tracks `offline`/`online` events and renders compact `Offline · saving on this device` `OfflineStatusPill`.
17. **Dead Code & Gate Stability**: Removed dead `buildQuickCoachBrief` and fixed `v122` template wait timing flake.

## Phase 2 — Daily Usability, Gym Ergonomics & Layout (Steps 20–29)

- **Superset Auto-Rest & Compact Layout**: Defers auto-rest until the final partner in a round completes, adds manual `Start rest` fallback, shows next-set weight/reps in `RestTimer`, and compacts active superset partner cards with an expandable full set list.
- **Toast & Editor Polish**: Expanded stacked Sonner toasts with `>= 44px` Undo button and `"Kept the newer bodyweight entry"` feedback; `+ Add exercise` uses blank `plannedReps: ""` everywhere.
- **Quick-Log `All sports` & HYROX Toggle**: Reserves final slot for `All sports` dialog (all 15 types + pin/unpin), drops untouched `"New exercise"` placeholder when adding an activity to an empty blank workout, adds `"Show HYROX simulation on Today"` toggle, and clarifies `"Show HYROX in Weekly"`.
- **Touch Targets & Landscape**: Expanded remaining `>= 44×44px` targets, added 44px muscle chips below `BodyCoverageMap`, and added `@media (max-height: 460px) and (orientation: landscape)` compaction.
- **Time-Window & Today Hierarchy**: Captioned `This week (Mon–Sun)` vs `Last 7 days (rolling)` with visible streak rule, unified `Run` naming, elevated scheduled-today `Start <name>` + two-a-day primary action, added `Training constraints` Settings home, and trimmed `FirstSteps` welcome to ~45 words + 3 actions.
