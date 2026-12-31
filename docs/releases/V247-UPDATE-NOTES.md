# Coach Loop 2.19.1 (build v247)

Fixes from two bug reports.

- **Intervals built from a plan** keep the whole time: "2 min 30 sec" is 2:30 and "1 h 30 min" is an hour and a half. Before, the second part was dropped.
- **A goal like "Row 5k"** follows your rowing. Before, it was measured against your runs.
- **"Bodyweight + 25 lb total"** in a pasted plan is 25 lb on top of your body. Before, it was read as 25 lb in all.
- **HYROX:** if you tap Done on the last part too early, Undo within 30 seconds keeps the clock going with no time lost. Before, the clock came back stopped.
- **Pasting a plan** points out a distance or time that looks like metres or seconds, such as 800 km of swimming. It is still read as written, so you decide.
- **A note that mentions [/FITLOG]** no longer cuts off the exercises after it.
- **Very long pastes** full of empty lines no longer freeze the screen.
- **Undo** after removing an interval round is fine with a double tap. Before, the second tap showed an error, though nothing was lost.
- **Damaged backups** are refused in the preview with a clear message, or merged safely. Before, the message could come only after you chose to restore.
- **For developers:** the development server is only reachable from your own computer, and the build tools are updated.

Your saved workouts are not changed.
