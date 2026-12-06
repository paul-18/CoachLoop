# Coach Loop v149 Update Notes

**Release:** `v149` (`00149`)

## Fixes & Hardening (Combined v148 Audit)

- **`SessionReceiptCard` Content & Scroll (`G-NEW-2`, `L-NEW-1`)**:
  - Excluded skipped and warm-up sets from the completed set count so it matches `workoutLiftingVolume`.
  - Added dedicated HYROX (`Total`, `Segments`) and cardio-only (`Duration`, `Distance` / `Activities`) summary tiles so non-strength sessions never display `0 lb · 0 done`.
  - Used `workoutDisplayTitle(workout)` for generic session titles and scrolled History to top on finish so the receipt card is never clipped at the top of the viewport.
- **Bodyweight EMA Tie-Breaking (`G-NEW-3`)**:
  - Replaced string `localeCompare` with `timestampMs(...)` epoch comparison when deduplicating same-day bodyweight entries across different timezone offsets.
- **PWA Hardening (`E-NEW-1`, `E-NEW-2`, `E-NEW-3`)**:
  - Added `public/404.html` GitHub Pages SPA fallback redirecting subpath 404s cleanly to `/CoachLoop/` (excluded from precache in `scripts/build-pwa.mjs`).
  - Added `pageshow` listener to Web Share Target consumption in `app/shell/app-screens.tsx`.
  - Validated `[FITLOG]` header presence in `launchQueue` file handling before opening the Import dialog.
- **Coach Tab & Docs (`BUG-05`, `BUG-03`)**:
  - Shortened the Coach quick-note placeholder so it fits cleanly without ellipsis clipping on `402px` phones.
  - Backfilled `CHANGELOG.md` (`v144`–`v149`) and added the missing `docs/releases/V144-UPDATE-NOTES.md`.
