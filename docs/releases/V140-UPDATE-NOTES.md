# Coach Loop v140 — Release Notes

- **Persistence & Schema Integrity**:
  - Fixed `/CoachLoop/<subpath>` IndexedDB scope resolution (`G-BUG-01`).
  - Preserved & replayed `pendingUpdatesRef` on commit failure with toast notification (`H-1`), cleared nudge `localStorage` keys in `resetAll` (`S-8`), and surfaced `ZodError` field names (`C-m-22`).
  - Added `substitutedForId` & `originBlockIds`, stripped dead `portraitLock`/`installedHintDismissed` & `"records"`, and added `normalizeLoadedState` non-destructive dedupe/repair (`H-M-4`).
- **Domain, Swaps, Discard, Segments & FITLOG**:
  - Matched temporary gym swaps by `substitutedForId` (`B-F-1`) and fixed `A->B->C->A` chains (`F-2`).
  - Allowed all-skipped workout completion (`F-F-2`), preserved `plan_change` swaps & pruned ad-hoc blocks on discard (`F-F-1`, `F-3`), and reset `hyrox.modified` (`F-7`).
  - Unconditionally rejected `AMRAP`/`EMOM`/`for time` in `parsePlanTextToSegments` (`BUG-03`), gated Coach export run/walk & effort summaries (`BUG-02`, `H-M-1`), and added `moveSegmentBlock` (`N-5`).
  - Removed dead `app/cloud-sync.ts`, `projectLocalOverrides`, and `.effort-wheel*` CSS.
- **UI, Paul's Requests (`P-4`, `P-5`, `P-6`) & PWA**:
  - Added `"Save as template"` confirmation `AlertDialog`s (`P-4`), direct Today → Settings Goals editing (`P-5`), and Calendar `events` markers & `phases` shading (`P-6`).
  - Added Workout Editor grouped `Move up`/`Move down`, pattern kind chips, clickable `×N −` toast, `>0s` interval guard, `rpe-`/`rir-` focus, Escape/non-empty name revert, `finishingRef`, and `manifest.webmanifest` `share_target` & `file_handlers`.
- **Verification**: Added `tests/v140-muse-fixes.test.ts` and `e2e/v140-offline-and-overflow.spec.ts`.
