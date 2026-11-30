# Coach Loop v129

100% local-first feature release adding split rotation, multi-day & template FITLOG imports, import progression diffs, one-tap busy-gym exercise swaps, separated athlete vs. coach notes, inline Progress muscle mapping, smarter final-set rest handling, and a quiet backup reminder.

- **Reusable Templates & Split Rotation**: Order saved templates into a repeating split (`Split rotation` dialog), see **Next up in split rotation** on Today with one-tap `Start`, `Queue`, or `Skip day`, automatically advance on workout finish, and preview or queue templates directly from Routine library.
- **3-Mode FITLOG Import + Progression Diffs**: Switch between `Single workout`, `Week / multi-day` (schedule 1–14 workouts at once with editable dates), and `Save as template` (with optional add-to-split toggle), with automatic multi-block detection and per-lift progression diff badges (`+weight`, `+reps`, `+sets`, `New exercise`, and ≥20% load / ≥6-rep hallucination warnings).
- **One-Tap Swap Exercise (Busy Machine)**: Tap the new header Swap button (`Swap <exercise>`) to pick from pattern-matched Quick swaps, keep remaining set/rep/RPE/RIR structure intact, and flag busy-gym swaps in the Coach brief as temporary substitutions so your coach keeps the original lift in future plans.
- **Separate Personal Notes vs. Coach Cues**: Workout-level `NOTES|` in FITLOG now populate read-only `Session coach cue` (`workout.coachNotes`), distinct from editable `Your session notes` (`workout.notes`) and exercise notes; coach cues carry through repeats/templates without polluting factual Coach exports.
- **One-Tap Muscle Mapping from Progress**: Tap unmapped exercise chips right inside `Strength coverage` on Progress to assign muscles inline via `MuscleMappingDialog` without leaving the Progress tab.
- **Smarter Rest Timer**: Automatically skips starting rest after the final open set of an exercise (building on existing per-exercise custom rest durations) and adds an optional screen-flash + best-effort vibration cue when rest completes while muted (`Workout defaults` toggle in Settings).
- **Quiet 14-Day Backup Nudge**: Shows a dismissible reminder on Today when logged training goes 14+ days without a fresh backup (snoozes for 7 days on dismiss and links directly to Backup in Settings).

See the [v129 changelog entry](../../CHANGELOG.md#v129--release) for full details.
