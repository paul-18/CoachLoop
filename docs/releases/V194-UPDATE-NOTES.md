# Coach Loop v194

## What changed

- **Today during a workout** shows what comes next: the exercise, "Set 2 of 3", "185 lb × 5" and the rest left. The rest reads the clock, so it is right after the phone was locked.
- **Log something else** now also holds Import template and "Travel, sleep or hard work" (it was called Log context). Today shows a trip or a hard week only while it is going on.
- **Finish workout** starts with sets, activities and what is not done, then "How hard was it?" and notes. An exact effort such as 7.5, the volume, the date and Save as template are under More.
- **Coach → Change and All options** use the same cards, round buttons and switches as the rest of the app. The summary itself has not changed.
- **Paste your plan** replaces "Bring a workout in".
- **Tests** are one line each: the latest result, the date and what changed since the last one. Opening one shows a small chart and every result. Results are compared only when they were measured the same way. A test can now be removed, with Undo.
- **Goals** are one line each. Tap to edit, move or remove; drag the handle, or use its arrow keys, to reorder.
- **Training calendar** fills the days you trained and outlines planned ones. Tap a day for the details.
- **History:** Edit, Repeat and ••• share one row, and Save as template is inside •••. Coach cue and Workout volume have an arrow.
- **Progress:** the strength number says "best in the last 42 days", with the change on its own line. The weekly card no longer shows a second set count. Settings links to Progress for choosing what it shows, instead of having its own copy.
- **Backup** says "Last backup: today, 12:36 PM".

## Fixed

- A quick second tap on the tick undid the set. It is now ignored for half a second.
- Messages covered Back and Review during a workout. They now appear under the top bar, and under the rest timer when it runs.
- "120s rest" was very small, and a weight range could split over two lines.

## Your data

Nothing about your saved log changes. Earlier backups still restore.

## How it was checked

New unit and browser tests cover the next-set card, double taps, message position, goal order, test charts and the redesigned screens at phone, sideways and tablet sizes.
