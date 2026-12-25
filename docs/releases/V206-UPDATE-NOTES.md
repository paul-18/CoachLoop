# Coach Loop 2.5.1 (build v206)

Only fixes, found by trying to break the app.

## Pasting a workout

- **FITLOG forgives small slips.** AI chats often write "5 reps", "135 pounds", "@8", "2 RIR", "90 sec", "2026/1/5" or an extra bar at the end of a line. These are now read. Anything that could mean two things, such as a bare 135 or 75%, is still refused and explained.
- **The check before you import** now shows reps-left targets (RIR). It only showed RPE.

## Intervals and CrossFit

- **"12 x 1 min hard / 1 min easy"** makes 12 of each. The easy part used to appear once, at the end. "20 sec on / 10 sec off x 8" works too. A longer cool-down is still done once.
- **A CrossFit workout** opens again exactly as you saved it. A move such as "Row for time" or "Score: total reps" could change the kind of workout or empty the list of moves.
- **Switching to Rounds** from one round gives a usual number of rounds, not "1 rounds".

## Numbers

- **Exact effort** must be a number from 1 to 10. Before, "99" or "abc" was saved. Efforts written as words in old workouts no longer show "/10".
- **Bodyweight, waist, set effort and HYROX boxes** take a comma, such as 82,5. Many phones only offer a comma on the number keyboard. Switching kg and lb, or cm and inches, with a comma used to keep the number and change only the unit.
- **Test results** with a comma, such as "82,5 kg" or "1,000 m", are read as one number.

## Goals, plans and muscles

- **"Sub 4 marathon"** and "half marathon in 1:45" mean hours. A mile is now a full mile, not 1.6 km.
- **Plan against done:** "8 per side", "30-45 sec" and "AMRAP" are compared the way you would.
- **Leg press calf raises** count for calves, and rear delt rows for rear delts.

## Your data

Nothing in your saved log is rewritten. Every earlier backup restores as before.
