# Coach Loop 2.4.1 (build v202)

Fixes only. Nothing looks or works differently apart from these.

- **CrossFit with a comma in a number.** "1,000 m row" was cut to "000 m row" when pasted, and split in two when typed. It is now kept as 1000 m. Workouts saved before this keep their old text, so check any with a number like that.
- **A workout board from your AI** is read even when the AI writes another type above it, such as `TYPE|circuit`.
- **Side Plank** is a hold with sets and the timer. It used to open as an activity that asked for kilometres. Side planks you already logged stay as they are.
- **Changing an old activity** from History no longer adds a button for it by itself.
- **A CrossFit result saved without a time** opens on your result with a Save button. It used to show Start clock.
- **Importing a week** says "1 activity" for a run or CrossFit day, in place of "1 exercise, 0 sets".
- **Muscles** no longer lists the empty exercise of a blank workout.
- **Combining the same backup twice** no longer says your measurements changed.
- **FITLOG lines with bullets or stars** are no longer called "normal words".

## Your data

Nothing about your saved log changes. Every earlier backup restores as before.
