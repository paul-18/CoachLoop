# Coach Loop 2.3 (build v200)

A deep check of the whole app. Mostly repairs.

## Fixed: things that could be lost

- **Undo after discarding a workout** disappeared before anyone could tap it. It now stays.
- **Discarding a workout started from a plan** put the plan back but dropped the sets you had logged, with no way back. It now has Undo as well.
- **Emptying the reps of a done set** to type a new number unticked the set, so it fell out of your totals. It now stays done while you type.
- **Combining with an older backup** could move an inserted set to the end, turn a finished workout back into a planned one, undo a finished sled set, or bring back a deleted waist entry.
- **An old backup without dates** did not bring back goals, coach profile or settings on a new phone.

## Fixed: wrong numbers

- **Run time** takes 27:30 or 1:04:10. When the time is not a whole number of minutes it is spelled out below, such as 27 min 18 sec.
- **A number that is too big or too small** is refused, and the old number stays. Before, 2730 minutes was saved as 1440.
- **The + weight button** skipped the first set. It now covers every open set, and waits until there is a weight to add to.
- **Copy as FITLOG** could show a planned time or weight of a sled set as if you had done it, and left out moves in a circuit or yoga.
- **A CrossFit workout** pasted with 21-15-9 between commas lost those numbers.

## Easier

- **Undo** for swapping an exercise, skipping the sets left and adding weight.
- **Choosing an exercise for an empty card** names it. Before, the swap button left an extra "New exercise" with skipped sets behind.
- **After tapping Undo in a message,** the next tab you tap opens. It used to jump back to the tab before.
- **A run you started with one tap** opens on the same small screen when you come back to it.
- **Search** understands db, bb, kb, rdl and ohp, and forgives one wrong letter.
- **Import workout** reads text with bold, bullets or spaces, and "30 min" or "5 km". A missing date is explained.
- **Clearer words:** Swap exercise, Skip the sets left, Show only the current exercise. Set types are written out: Normal, Warm-up, Failure, Drop.
- **Log bodyweight** no longer opens the keyboard by itself, and units are buttons. Load & units has buttons too.
- **Bigger rows** in menus, and slightly brighter small text.

## Your data

Nothing new is stored. Earlier backups restore as before.
