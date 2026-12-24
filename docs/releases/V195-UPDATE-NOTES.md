# Coach Loop v195

## What changed

- **Goal progress** (Settings → Goals and events). The app reads the goal you wrote and looks in your log:
  - a lift, "Bench 225 lb for 5": your best set of that lift. An incline or dumbbell bench is never mixed in.
  - a run, row, swim or ride with a time, "Run 5 km under 22 minutes": your best time over that same distance, from workouts and tests.
  - a distance, "Run 10 km": your longest so far.
  - reps or a hold, "10 pull-ups", "Plank for 2 minutes".
  - days a week, "Train 4 days a week".
  - body weight, "Get down to 180 lb": where you are now and how much is left.
  - When the goal is unclear, or nothing matching is logged, no number is shown.
- **Gyms** (Coach, and Settings → About you). Add a place, tap what it has, and pick it on the day. It fills in Equipment in the summary for your AI. Typing other equipment under All options still wins.
- **Bodyweight moves** show reps only. Tap the set number, then **Add weight**, to bring the weight box back.
- **Rep ladder** (••• on an exercise). It replaces sets you had not started; finished sets and warm-ups stay. Undo is offered.
- **Tick-only items.** Under Add exercise or Add activity → Create, choose "Nothing, just tick it off". Add time or notes later from its ••• menu.
- **Finished exercises** close to a shorter row. Tap it to open it again.

## Your data

New: saved gyms, and a mark on tick-only items. Both are in backups. Earlier backups still restore.

## How it was checked

New unit and browser tests cover goal reading (including goals that must stay without a number), gyms after a reload, ladders with Undo, bodyweight sets, tick-only items and closed exercises.
