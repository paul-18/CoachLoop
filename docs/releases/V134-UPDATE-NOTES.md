# Coach Loop v134 Update Notes — Loop 2 Final Polish

This follow-up polish release resolves the 5 remaining edge cases and visual details uncovered during Bug-Check Loop 2 (`v133` code diff audit + live `390×844` WebKit/Chromium PWA verification).

## Fixes Included in v134

- **History Segmented Run Breakdown**: Gated `Running only:` and `Walking only:` rows in History on actual segment evidence (`value !== null || (!fullyRecorded && done > 0)`), preventing `"Walking only: Not recorded · Not recorded"` on unlogged runs or runs without walk intervals.
- **Interval Group Reordering Integrity**: Added `moveUngroupedSegmentAcrossBlocks` so moving `Warm-up` or `Cool-down` past a collapsed repeat group swaps across the whole contiguous repeat block without interleaving iterations.
- **Completed Segment Plan Target Safety**: Adjusting `Plan (m:ss)`, `Plan (m)`, `−15s`, `+15s`, or preset chips on an already-completed segment no longer flips `status` to `"modified"` with null actuals (`"Not fully recorded"`).
- **Swim & Circuit Grouped Stepper Parity**: Added `Actual m:ss` / `Actual m` no-op and clear-to-completed guards, `rest` distance clearing, and inline `Plan ready -> Build intervals` support inside `GroupedActivityStepper`.
- **Clean Single-Arrow `NativeSelect`**: Suppressed browser-native `<select>` triangles (`::picker-icon { display: none; }` plus inline `appearance: "none"`) so only the crisp custom chevron renders in `Build your coach brief` and forms.
