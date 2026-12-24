# Coach Loop v168

Consistent numbers update. Volume, coverage, PRs and exports now follow the same rules.

## Your totals may change
- `12/side`, `8 each leg` and similar sets were left out of lifting volume. They now count both sides, so `12/side` is 24 reps. **Past workouts with per-side sets will show higher volume.** Nothing in your saved log is changed.
- Loads marked per hand (`40 lb each`) already counted both hands. A per-hand set done per side is doubled once, not twice.
- If the target is `12/side` and you log `10`, that means 10 per side.
- `Bodyweight + 25 lb` counts the added load whether you typed it or imported it. Typed sets were left out before.
- Timed sets such as `30 sec` still add no volume.
- Per-side and timed sets now count toward muscle coverage, training days and your streak.

An older plan that says `10` in the reps box and "per side" only in its notes still counts as 10. Change the reps to `10/side` if you want both sides counted.

## PRs
- History, the workout screen and the finish card now use one set of rules, including the order of two workouts on the same day.
- **Rep PR** means more reps than you have ever done at that weight or heavier, at a weight you have used before. Before, 60 lb x 2 could earn one after 200 x 1 and 50 x 30.
- A first session with an exercise sets a baseline and no longer shows a PR flag in History.
- Per-side sets are compared only with other per-side sets.
- Typed and imported `Bodyweight + added` sets share one PR history and one trend.
- Plain **Squat**, **OHP** and **Shoulder press** now get estimated 1RM, PRs and trends, matching Strength profile.

Some old PR flags will disappear or move because of these rules.

## Coach Brief
- `Bodyweight + 25 lb` is no longer shortened to "Bodyweight".
- RPE and RIR both appear when both were saved.
- Your notes on skipped or unfinished activities are included.
- Strength exercises inside a HYROX workout are included.
- "Most recent session" no longer claims there were no skipped workouts.
- The AI is now asked to write unilateral reps as `10/side`, so new plans count both sides.

## CSV and history text
- A skipped workout lists each planned set and activity, not only one row.
- An activity with every interval done is marked completed, not partial.
- A new last column, `set_tags`, shows failure and drop sets.
- Copied history keeps sets with different effort, failure or drop-set marks separate.

## Restoring on a new phone
- **Start blank** and the starter setup no longer count as newer edits, so merging a backup brings back your goals, coach profile and settings.
