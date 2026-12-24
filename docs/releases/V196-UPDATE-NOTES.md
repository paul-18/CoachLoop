# Coach Loop v196

## What changed

- **Your own activities** (Today → Log something else). **New** makes a button with a name, a picture and what you write down: time, time and distance, or just a tick. The picture follows the name until you choose one. Change or remove one under **Choose which come first**. Removing a button keeps the workouts you logged.
- **Other** asks "What did you do?" first. "Give it its own button for next time" is on unless you turn it off.
- **CrossFit** has its own screen: the kind of workout, its length, rounds or time cap, and one move on each line. The clock starts after 10 seconds. It counts down for an AMRAP, minute by minute for an EMOM and up for the rest. Results are rounds and extra reps, or minutes and seconds. In Progress it counts with Circuits.
- **Pasting a CrossFit workout** works in the moves box and in **Import workout**. Common ways of writing one are understood, such as "3 RFT" or "21-15-9 for time".
- **Bike, row and swim** have Steady and Intervals. Swim distances go up by 25 m.
- **Grappling and water polo** count rounds and how long each one was. If you leave the total time empty, it is worked out from those.
- **Circuit, FORCE and Mobility** open on a short screen instead of the full editor, which is still one tap away.

## Your data

New: round length and extra reps on an activity. Both are in backups. A CrossFit workout is saved as one line of text, so earlier versions can still read it. Earlier backups still restore.

## How it was checked

New unit and browser tests cover reading pasted workouts, the clock, results through a backup and FITLOG, own activities after a reload, and intervals for each sport.
