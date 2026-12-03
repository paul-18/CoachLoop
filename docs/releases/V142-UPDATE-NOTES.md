# Coach Loop v142 Update Notes

Release `v142` (`00142:`) resolves findings across persistence, domain logic, FITLOG interchange, UI controllers, and mobile (`402×874`) views from the 5-track `v141` audit:

- **Persistence, Storage & PWA**:
  - Fixed `writeSnapshotOnce` error propagation and `QuotaExceededError` pruning recovery for critical checkpoints (`before-restore`, `before-evidence-migration`).
  - Guarded `useLocalEditorLease.retry()`, `editor-lease` duplicate release notifications, `update-coordinator` reconcile error loops, `rest-chime` stale resume beeps (`chimeToken`), `useWakeLock` pending-resume re-acquisition, `useLocalDay` long-timeout clamping, and `useOfflineStatus` `"parsed"` state handling.
  - Added `deletedAttemptIds` to benchmarks & cloud-sync merges, `delete` for `undefined` conflict values, URI decoding in `portable-backup`, expanded `recoverDeleted`, and `share_target` `title`/`url` params in `manifest.webmanifest`.
- **Domain & FITLOG Interchange**:
  - Fixed `parseExactReps` (`8-8` rejection), `collapseTemporaryGymSwaps` multi-hop chains and live `supersetId` transfer, `workout-copy` `originBlockIds` clearing, `substituteExercise` self-swap blocking, and `workoutTransitions` template guards + `gym_busy` superset restoration.
  - Fixed `isWorkoutFullySkipped`, `supersetLabels` past 26 groups, `training-coverage` / `training-metrics` `!set.skipped` filtering, and `benchmarks` invalid-date handling.
  - Updated FITLOG v3 to support `bw +` loads, line-start `[FITLOG:]` tags, `TYPE` after `EFFORT`, and reject `rest` distances, blank `SEGMENT|other|||`, and v3 `force` segments.
- **Views, Editor, Demo Isolation & Mobile CSS**:
  - Isolated Demo Undo toasts (`toast.dismiss()` on demo enter/exit + `demoActiveRef` checks), guarded `putWorkout` by status, and added `pushEditorHistory()` to `resumeWorkout`.
  - Fixed Today bodyweight nudge (`prevPromptOpen`), `ImportWorkoutDialog` & History Export sticky footers on `402×874`, accurate Coach brief notes disclaimer, `useLocalDay()` across review/date dialogs, `m` units for swim/row in `training-review`, `benchmark-settings` `deletedAttemptIds` + Undo, `DialogHeader` close-button clearance, `NativeSelect` margin/chevron alignment, `.demo-bar` z-index, and `.mobile-nav` opacity.
