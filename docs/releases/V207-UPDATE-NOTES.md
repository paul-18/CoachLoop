# Coach Loop 2.5.2 (build v207)

Fixes from an outside bug report. Every point in it was checked first.

## During a workout

- **Supersets take turns properly.** Warm-ups used to count as rounds. With two warm-ups on the first exercise, the app then sent you to the partner for several sets in a row. Warm-ups now come first, then the exercises alternate.
- **A folded partner opens by itself** when it is its turn.
- **Changing an old superset in History** no longer moves the page.
- **Add weight and Add help** on a bodyweight set leave the cursor in the new box. The closing menu used to take it away.
- **Hold timer.** Typing 45 for a "30 sec/side" plank keeps the countdown and both sides. Typing a note while it runs no longer pulls the page back.

## Undo and goals

- **Undo after "Returned to planned workouts"** could leave two workouts open if you had started another one. The first one now stays in your plan with the sets you ticked, and the app says so.
- **Goals only count finished workouts.** A set ticked in an open workout could already show a goal as reached.

## Small fixes

- FITLOG reads short holds such as 0:05.
- In a kg log, sled and carry rounds pasted without a weight now use kg.
- Text boxes keep their full size on a computer.

## Your data

Nothing in your saved log is rewritten. Every earlier backup restores as before.
