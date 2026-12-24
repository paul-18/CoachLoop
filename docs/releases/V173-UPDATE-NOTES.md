# Coach Loop v173 — planned drop sets, full names and safer merges

## New
- FITLOG has a value for drop sets and sets to failure: `DROP`, `FAILURE` or `DROP FAILURE` in the last SET column, where `WARMUP` already went. The copied instructions teach your AI how to use it.
- These sets are marked in the import preview, the plan preview and the workout. The coach brief keeps the plan and the result apart, so a set you stopped early is not reported as failure.
- The rest timer does not start before a drop set.
- The exercise name has a full line on the workout card. The drawing, rest time and buttons sit underneath.

## Fixed: merging and backups
- Deletions are remembered up to 10,000 instead of 500. Past 500, merging an old backup could bring deleted workouts back.
- A streak goal survives when the other copy has newer settings.
- A finished workout stays finished when the other copy still has it open.
- A deleted waist entry no longer hides a real one on the same date.
- Two copies that linked the same exercise names in opposite directions no longer split that exercise.
- Edits from a phone with a wrong future date are no longer lost to an empty log.
- The restore preview lists your own exercises, and **Recover deleted** brings them back.
- A merge that is too large says so in plain words.

## Fixed: copying and plans
- Copy as FITLOG used planned weight or effort where a finished set had none logged. It now leaves them blank.
- `10` logged against `12/side` copies as `10/side`.
- Skipped sets are left out of a copied plan and named, and so are sets with a load FITLOG cannot accept.
- `6 x 400 m, 90 s rest` rests after every repeat instead of once, and `3 x (4 x 100 m)` is 12 repeats instead of 3.
- Energy and effort typed as `7,5` are read as 7.5.

## Fixed: screens
- Progress compares this week with the same days last week, not with a full week.
- Exercise search puts names that start with your word first. Recent shows each exercise once.
- Today's plan opens by itself again after midnight.
- Dates sit in the middle of their boxes, and long effort text fits on the share card.
- Opening a window moves VoiceOver and keyboard focus into it, without opening the on-screen keyboard.

## Data
- Two new optional set fields, `plannedDropSet` and `plannedFailure`. Existing logs and older backups load unchanged.
