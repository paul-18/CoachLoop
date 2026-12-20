# Coach Loop v158 Release Notes

**Release:** `v158`

## Fixes & UX Improvements
- **Quick-Activity Review Header Clearance**: Removed `.page-stack` top-padding conflict from `.workout-main` and measured `.workout-header` height dynamically so `Log Run`, `Log Soccer`, etc. always render below the fixed header on mobile.
- **Coach Single-Row Energy Slider**: Replaced the 2-row 1–10 energy grid with a single-row slider + `Unspecified` / clear pill beside `7d | 14d`.
- **Workout Editor & Circuit**: Shortened `"Review workout"` to `"Review"`; fixed stale `workout`/`exercise`/`efforts` closures; added mixed-unit tags (`lb`/`kg`) in set rows; fixed insert-set toast numbering; removed duplicate Circuit rounds bars, `"Add station added"` toast, and `"Interval"` fallback labels; added quick-pick exercise chips; wrapped superset plate copy.
- **HYROX, Progress, History & Toasts**: Added 1-tap `Undo` and debounce indicator in `.hyrox-controls`; fixed `calendarRequest` on the Calendar subtab and added `+ Plan workout` on future dates; preserved History `sessionStorage` on Demo exit; moved toasts to `bottom-center` above `.mobile-nav`; enforced `<= 402px` body width and `>= 44px` touch targets.
- **Domain & Persistence Hardening**: Fixed `"As prescribed"` on unfinished planned workouts, `includeFitlogRules` reload persistence, `workoutToFitlogV3` modified `REPEAT` serialization, `bodyweight:added` comparison scoring/trends, HYROX final-split undo pause flag, `migrateAcceptedEvidence` optional legacy arrays, legacy benchmark tombstone resurrection on merge, `portableBackup` double `decodeURIComponent`, and pre-read `MAX_BACKUP_BYTES` validation.
