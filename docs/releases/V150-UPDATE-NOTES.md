# Coach Loop v150 Update Notes

**Release:** `v150` (`00150`)

## Data Integrity & High-Severity Fixes

- **Bodyweight Undo Guard (`FIX-01`)**: `restoreDeletedBodyweight` in `app/shell/use-progress-actions.ts` now refuses to overwrite or clobber a newer same-day bodyweight reading when Undo is triggered for an earlier deleted entry.
- **Per-Activity Cardio Restore-Merge (`A-CAR-1`)**: Added `mergeCardio` in `app/persistence/cloud-sync.ts` and `updatedAt` stamping across cardio activity edits/completions so local cardio edits survive `mergeRestoredState` when a backup copy has a newer workout timestamp.
- **HYROX Weekly Card Toggle (`A-S-1`)**: Removed the `effectiveSelected` force-append of `"hyrox"` in `app/domain/weekly-cards.ts`; the HYROX card now renders only when explicitly enabled.
- **Backup Freshness on Edited Sessions (`UX-06`)**: `workoutLatestBackupTimestampMs` and `sessionsChangedSinceBackup` in `app/domain/backup-reminder.ts` compare `max(updatedAt, completedAt)` against the last export timestamp, counting multiple edits to the same session as 1 changed session and distinguishing saved-on-device vs. export-requested status copy in `app/views/settings-view.tsx`.
- **Session Receipt History Sync (`FIX-05`)**: `resolveSessionReceipt` in `app/views/session-receipt.tsx` (wired through `app/shell/app-screens.tsx` and `app/shell/use-workout-controller.ts`) re-derives or clears `lastSessionReceipt` when a completed session is edited or deleted in History.

## Workout, Progress & Interchange

- **Since-Last-Brief Filtering (`FIX-03`)**: `app/interchange/coach-export.ts` now filters `sinceAt` using strict `>` epoch comparison for both completed and skipped sessions, preventing earlier same-day or boundary sessions from being re-sent.
- **Async Snapshot Quota Retry (`FIX-04`)**: `writeSnapshotOnce` in `app/persistence/training-storage.ts` propagates async IndexedDB `request.error` / `transaction.onabort` `QuotaExceededError`s so critical-snapshot pruning and retry run reliably.
- **Count-Aware Multi-Block FITLOG Rules (`FIX-08`)**: `fitlogOutputRules` / `fitlogV3Instructions` / `fitlogV3Reminder` in `app/interchange/fitlog.ts` and `coach-export.ts` adapt output-count phrasing so multi-day and template briefs never contradict the requested block count with `"exactly one"`.
- **Progress Empty-State Scan (`FIX-09`)**: `hasVisibleSectionsForProgressTab` in `app/views/progress-view.tsx` scans all `PROGRESS_SECTION_OPTIONS` (including the enabled Calendar tab) rather than only the 4 default section IDs.
- **Demo Planned Weighted Load (`UX-04`)**: `app/domain/demo-session.ts` sets `loadType: "weighted"` on weighted demo planned sets so demo lifting volume matches imported FITLOG sets.
- **Blank & Rep-Range Explicit-Reps Rules (`UX-05`)**: Blank workouts (`makeBlankExercise` / `makeBlankWorkout`) no longer prefill `8` reps and require actual reps before completion; rep-range sets (including en-dash `8–12`) require explicit entered reps while exact-target programmed sets keep one-tap completion.
- **Warm-up & Editor Label Clarity**: Added `"Warm-up logged. Complete a working set or activity to finish."` when only warm-ups are complete, and disambiguated header `"Done"` → `"Review workout"` and activity `"Done"` → `"Mark activity complete"`.

## Coach Tab Overhaul

- **Saved Constraints in Quick Brief (`FIX-02`)**: `buildQuickCoachBrief` in `app/views/coach-view.tsx` pulls saved restrictions, equipment, sleep, soreness, and session time instead of hardcoded blanks.
- **Unspecified Energy & 44px 1–10 Grid (`UX-01`)**: Default Coach energy is now `Unspecified` (never assumed `8/10`), with a 2-row `1–10` + `Unspecified` picker (`>= 44×44px` hit areas, zero overflow at `390px`) persisted with local calendar-day (`YYYY-MM-DD`) expiry in `app/domain/coach-draft.ts`.
- **Shared Coach Draft (`UX-02`)**: Unsent Coach draft state (note, date window, same-day energy, overrides) persists across tab switches and modes (`Quick`, `Full`, `Multi-day`, `Templates`) via `use-shell-model.ts`, with `"Clear draft"` resetting only unsent fields.
- **Brief Section Toggles & Exact Preview (`UX-03`)**: Added `"Included in brief"` toggles (Waist/other measurements OFF by default; Goals, Recent training, Current restrictions, Bodyweight, Saved notes, Profile/PRs, Schedule ON) wired into `coach-export.ts`, plus `"Preview exact text"` showing the exact copied string and character count.

## Today, Date Transitions & Mobile Ergonomics

- **Today Primary Start CTA**: When a workout is scheduled for today, it receives the sole full-lime primary `Start` CTA while Split Rotation and upcoming cards downgrade to secondary outline emphasis.
- **Future & Overdue Date Transitions**: Future planned cards show `"Preview"` (`Start today` / `Reschedule` / `Keep scheduled for [date]`); overdue workouts prompt explicitly between `"Log for [date]"` and `"Perform today"`.
- **iOS Weight/Reps Input Scroll-Jump Fix**: Added `.set-input { position: relative; }` in `app/globals.css` and guarded `reanchorFixedChrome` / `onFocusIn` / `onFocusOut` / `onVisualViewportScroll` in `app/shell/app-screens.tsx` (removing `window.scrollBy(0, 0)`).
- **Touch Targets & Landscape Clearance**: Enforced `>= 44×44px` hit areas on `.rail-tab`, `390px` `.calendar-day` cells, and workout editor icon/rest buttons, plus `874×402` landscape Today `scroll-padding-bottom` / `.app-main` clearance.

## Deferred

- **`M22` (Coach-Cue Export)**: Intentionally deferred pending a FITLOG v3 serializer design decision.
