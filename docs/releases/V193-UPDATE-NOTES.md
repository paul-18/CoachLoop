# Coach Loop v193

## What changed

- **The top bar stays still in a workout.** iPhones slide the whole page when the keyboard opens, and the bar went with it. Now only the workout moves up to show the box you tapped, and it stays there when the keyboard closes.
- **No more flicker while typing.** "Saving…" came and went with every letter and could change the height of the bar. It now shows only when a save takes longer than two seconds. A failed save is still shown at once.
- **Add exercise with the keyboard open:** the window fits above the keyboard, so the search box and the first results are visible. A new search always starts at the top of the list. Pop-ups with a text box no longer hop when the keyboard opens.
- **View exercise history** lists what you did, such as "185 lb × 5 @ RPE 8". The text you copy for a coach still says when a set followed the plan.
- **Offline** is a small gray word instead of a yellow message.
- **Interval run** has its own name, whichever kind of run you tapped before.

## Your data

Nothing about your saved log changes. Earlier backups still restore.

## How it was checked

The keyboard was measured on an iPhone simulator with the app on the Home Screen, frame by frame. New browser tests cover typing, a low box, exercise search, history wording and the interval name.
