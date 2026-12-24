# Coach Loop v167

Data safety update. It stops the app from quietly changing, dropping or hiding what you logged.

## Numbers
- A comma is read as a decimal: `92,5` saves 92.5. It used to save 925.
- Text in a different unit is refused with a message: `100 kg` in a lb box, `5 mi` in a km box, `30 min` in a seconds box. The unit used to be dropped.
- `1,000` is refused because it could mean two numbers. Your previous value stays.
- A value outside the allowed range still gets limited, and the app now says so.

## Copy as FITLOG
- `12/side`, `8 each leg`, `30 seconds each side`, `120 total` and `AMRAP` now copy and import again. An imported `12/side` set completes in one tap.
- A completed workout copies only the sets, intervals and efforts you finished. Skipped work is no longer exported as done.
- If something cannot be copied, the message names it. Your saved workout still has everything.
- A `[/FITLOG]` tag typed inside a coach note no longer cuts the block short.

Volume, muscle coverage and PRs do not count per-side or timed reps yet.

## Coach
- The 7-day and 14-day Quick Brief no longer follow a hidden cutoff date from the full brief.
- Spaces no longer disappear while typing in **Anything to emphasize?**

## Saving and recovery
- If deleting, starting, importing or finishing fails to save, **Retry action** repeats it. If you changed the log since, the app asks you to repeat the action instead, so newer edits are never overwritten.
- The save warning sits below the workout header, so **Back** stays reachable, and it has an **Export backup** button.
- The "Your local log could not be opened" screen can restore a backup file. The unreadable log is kept as a recovery copy first.
- Erasing an already empty log keeps the recovery copy that holds your history.

## Merging backups
- A deleted bodyweight entry can no longer remove a valid one from the same date.
- A record with a date far in the future, from a wrong device clock, no longer beats real edits.

## Custom exercises
- **Create "…" as Custom** now opens the form with the name filled in.
- An exercise named `constructor` or `toString` no longer crashes the workout or Settings.
- Exercise artwork follows aliases regardless of capital letters.
