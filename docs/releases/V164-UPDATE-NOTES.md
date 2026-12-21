# Coach Loop v164 — Release Notes

Coach Loop `v164` closes out the remaining `v162` combined-audit findings across 3 waves:

## Wave 1 — Transactional Storage, Merge & Undo Safety
- **IndexedDB revision guard (`A1-21`):** Added a per-session `state-revision` check inside `STATE_STORE` transactions so a stale tab cannot overwrite a newer tab's saved log.
- **Merge & backup hardening (`A1-08`, `A1-09`, `A1-12`, `A1-13`, `A1-17`):** Clamped far-future `updatedAt` timestamps in LWW merge and `portableBackup`, preserved `pendingConflicts` in `portableBackup` when `canonical === displayed`, compacted conflict caps on merge, stripped tombstone-overlapping live IDs on local load, and stamped nested `updatedAt` inside completion helpers.
- **Undo & activity-completion safety (`A1-24`–`A1-27`):** Added a `logEpochRef` guard to delete/discard/bodyweight Undo closures across reset/replace, prevented rest-only/all-skipped activities from auto-completing, converted remaining interval/round Undos to ID/delta-safe behavior, and preserved metadata edits when exiting History edit after removing sets.

## Wave 2 — Strict Coach Briefs, FITLOG v3 & Calculation Honesty
- **All-off Coach brief & profile hardening (`N2`, `N5`, `N8`):** Gated `SAVED PLANS`, `EXISTING SAVED TEMPLATES`, and `TODAY` readiness when all 9 brief sections are off; broadened `profileForBlockCount` for edited single-session profiles; validated energy inputs as `1–10` before formatting.
- **FITLOG v3 completeness (`F2`, `F3`, `F5`):** Preserved `INTERVALS|` on segmented/efforts export branches, aligned `canSerializeFitlogV3` with parser caps, and surfaced root-cause line errors in `parseFitlogWithRecovery`.
- **Missing ≠ zero in weekly cards (`C-2`, `A1-03`):** Displayed `—` instead of `0 min` for duration-less non-distance weekly cards and distinguished bodyweight-only strength from loaded strength in `weeklyLoggedLabels`.

## Wave 3 — Real Code-Split, Multi-Year Scale, Progress Tab Memory & iOS Polish
- **True `workout-editor` & `hyrox-ui` code-split (`PERF-02`, `PWA-02`):** Decoupled `vite.config.ts` `manualChunks` so `dist/index.html` no longer preloads `workout-editor` or `hyrox-ui` on cold boot, enforced in `scripts/check-pwa.mjs`, and excluded `splash/` and `screenshot-*` assets from the atomic `sw.js` precache list.
- **Multi-year scaling (`PERF-03`, `PERF-04`) & Option B Progress tab (`UX3-02`):** Eliminated duplicate cold-load Zod parsing via `admitValidatedState`, narrowed `buildExerciseTrends` memo dependencies, and remembered your last-selected Progress sub-tab in `localStorage`.
- **iOS keyboard & PWA polish (`BUG-03`, `UX3-03`, `PWA-01`, `PWA-05`):** Wired `window.visualViewport` `--kb-inset` clearance for bottom-anchored mobile dialogs, increased mobile `Input` height to `min-h-11` (`44px`), replaced the narrow manifest placeholder screenshot with a synthetic-data screenshot, and updated the Today update-badge `aria-label`.
