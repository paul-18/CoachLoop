# Coach Loop v141 — Release Notes

- **Pass 2 Code Audit & Live `402×874` PWA QA Fixes**:
  - **No Stacked Modals**: Finish → `"Save as template"` now closes the Finish modal before opening the `"Save as template?"` confirmation `AlertDialog` and returns cleanly (`returnToFinishAfterTemplate`). Settings → `"Edit training goals"` (`P-5`) now hides while `"Add/Edit training goal"` is open and shows an empty state when 0 goals exist.
  - **Mixed-Block Interval Reordering & Undo**: `GroupedActivityStepper` `Move up` / `Move down` now counts both repeat groups and standalone loose segments (matching `moveSegmentBlock`), ungrouped `Duplicate` enforces the 100-segment cap with Undo, and `"Complete all remaining"` toasts match the button label.
  - **Coach Brief & Demo Isolation**: `CoachDialog` resets its draft state on Demo mode toggle or backup reset/restore (`coachCheckIn` change), updates `days` and `mode` when `initialPlanKind` changes, and removes the `"override the single-workout rule below"` wording in template mode.
  - **iPhone 17 UI Polish**: Calendar detail event labels match the pink (`#f472b6`) dot/legend with `minmax(0, 1fr)` wrapping, `SavedPlanPreview` title adds right padding to clear the `×` Close button, Settings restore dropdown text fits on one line, and the Swap placeholder fits mobile width without clipping.
- **Verification**: Added `tests/v141-pass2-fixes.test.ts` and extended `e2e/v140-offline-and-overflow.spec.ts` to verify Progress Calendar overflow.
