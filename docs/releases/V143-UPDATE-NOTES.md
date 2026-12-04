# Coach Loop v143 Update Notes

Release `v143` (`00143:`) fixes editing RPE/RIR on completed sets in the workout editor:

- **Completed-Set RPE/RIR Editing (`EffortInput`)**:
  - Replaced the raw `<Input>` inside `Effort · optional` in `app/views/workout-editor.tsx` with a buffered `EffortInput` component.
  - Transient or out-of-range keystrokes while typing (e.g., `"8."`, `"."`, `"0"`, `"89"`, or clearing before typing a new value) stay in local draft state and are never committed to `editedSet()`, so completed sets remain complete without triggering `"This set is now incomplete"`.
  - Valid values (`1–10` for RPE, `0–10` for RIR, or blank) commit immediately, and trailing decimal dots (e.g. `"8."` -> `"8"`) normalize on blur while invalid blurred drafts revert with a clear toast.
- **Tests**:
  - Added `tests/v143-rpe-edit.test.ts` and an iPhone 17 (`402×874`) E2E test in `e2e/v142-audit-fixes.spec.ts`.
