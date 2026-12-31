# Coach Loop 2.18.2 (build v245)

Fixes from trying supersets by hand in the iPhone simulator.

- **Swap an exercise in the middle of a superset** and the app still knows which round you are in: the right set is next, rest comes after the round, and the line above the set is true. Before, the new exercise started again at round one.
- **Superset with…** keeps the exercise you are on in the same place on the screen. Before, it could slide off the top when another superset moved under it.
- **Today** counts sets the same as the workout after a swap. Before, the set that moved was counted twice.
- **History** says "Swapped", not "Skipped", for sets that moved to another exercise.
- **Pasting a week** no longer calls fewer reps or less weight "progressed": it says "lower", or "changed" when it is a mix. Supersets show A1 and A2 there too.

Older backups still open, and everything stays on your device.
