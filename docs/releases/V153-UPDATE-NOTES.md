# Coach Loop v153 Update Notes

**Release:** `v153` (`00153`)

- **`[V153-1]` Code-Splitting (`21aa5e8`)**:
  - Moved `CoachCue` and `WorkoutVolume` into `app/views/workout-badges.tsx` so `TodayView` and `HistoryView` no longer pull `workout-editor.tsx` into the initial bundle.
  - Lazy-loaded `WorkoutEditor` and `HyroxWorkout` via `React.lazy` + `<Suspense>` in `app/shell/workout-screen.tsx` with dedicated Rollup/Rolldown chunks in `vite.config.ts`.
  - Cold-boot bundle impact: `index-*.js` reduced from `483 KB` to `302 KB` (`80.73 kB` gzip) and `vendor-ui-*.js` from `134 KB` to `62 KB`.

- **`[V153-2]` Dark-Mode iOS Splash Screens (`7904ff7`, `E-F10`)**:
  - Added `scripts/generate-splash.mjs` and 7 deterministic `#10120f` PNG splash images under `public/splash/` linked via `<link rel="apple-touch-startup-image">` in `index.html`.

- **`[V153-3]` Legacy Shim Cleanup (`dab3a6e`)**:
  - Updated legacy imports in `tests/training-regressions.test.ts`, `tests/training-workflow.test.ts`, and `tests/hyrox.test.ts` and deleted the 11 one-line root `app/` re-export shims.
