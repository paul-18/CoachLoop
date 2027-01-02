<div align="center">

# Coach Loop

**A private training log that works with any AI coach.**

Log your training. Copy a summary to your AI. Import the workout it writes.

[![Open the app](https://img.shields.io/badge/Open-Coach%20Loop-brightgreen?style=for-the-badge)](https://paul-18.github.io/CoachLoop/)

Free · No account · Works offline · Your log stays on your device

</div>

<p align="center">
  <img src="docs/screenshots/01-today.png" width="32%" alt="iPhone showing Today: the week, today’s planned workout and the start button" />
  <img src="docs/screenshots/02-workout.png" width="32%" alt="iPhone showing a superset with one set of each done, and the rest timer" />
  <img src="docs/screenshots/07-mobility.png" width="32%" alt="iPhone showing mobility moves, each with a play button that finds a form video on YouTube" />
</p>
<p align="center">
  <img src="docs/screenshots/08-form-video.png" width="32%" alt="iPhone showing how to do a bench press in three steps, with a button to watch the form on YouTube" />
  <img src="docs/screenshots/09-superset.png" width="32%" alt="iPhone showing picking any exercise in the workout to superset with" />
  <img src="docs/screenshots/03-best-lifts.png" width="32%" alt="iPhone showing Best lifts, each with how close it is to the best ever" />
</p>
<p align="center">
  <img src="docs/screenshots/04-coach.png" width="32%" alt="iPhone showing Coach, which copies a summary for your AI chat" />
  <img src="docs/screenshots/05-muscles.png" width="32%" alt="iPhone showing a muscle map of the last 7 days, with sets per muscle" />
  <img src="docs/screenshots/06-share-card.png" width="32%" alt="iPhone showing a finished workout as one picture to share" />
</p>

<p align="center"><sub>Sample data</sub></p>

## What it does

- **Logs strength, cardio, intervals, CrossFit, mobility and HYROX.** Sets, reps, load, RPE, warm-ups, drop sets, supersets, assisted pull-ups, timed holds, plate maths and rest timers.
- **Works with the AI you already use.** Coach Loop writes a summary from your goals and recent training. You paste it into ChatGPT, Claude, Gemini or another assistant, then import the workout it sends back.
- **Shows your progress.** Best lifts, strength trends, a muscle map, bodyweight, tests, goals and a training calendar.
- **Fits your week.** Choose a streak goal from 1 to 7 days, pause it when you are sick or away, save templates, and log field work, travel or poor sleep as context for your coach.
- **Shares your workout.** Turn the whole session into one picture to post or send.

Coach Loop has no built-in AI and never sends your training anywhere. You choose what to copy.

## Get started

1. Open **[paul-18.github.io/CoachLoop](https://paul-18.github.io/CoachLoop/)**.
2. Add your goals and coach profile in **Settings**, or explore the sample log first.
3. In **Coach**, copy your summary and paste it into your AI chat.
4. Copy the workout it returns, then use **Today → Import workout**.

You can also skip the AI and start a blank workout.

### Install on iPhone

1. Open the app in **Safari** and tap **Share**. If you do not see it, tap **•••** first.
2. Scroll down, choose **Add to Home Screen**, then **Add**.
3. Open it once from the new icon while online. **Settings → About and updates** shows when it is ready to use offline.

## Back up your log

> [!IMPORTANT]
> Your log is stored only on your device. It does not sync, and clearing browser data can erase it.

Use **Save** at the top of **Settings** regularly and keep the file in Files or iCloud Drive. Use **Backup and restore → Restore a backup** to move to another device. Backups contain personal training data, so do not upload them to GitHub.

## FITLOG

FITLOG is the plain-text format your AI uses to send a workout back. The app includes the full instructions in your summary.

```text
[FITLOG:3]
WORKOUT|Example strength and easy run|2026-11-01

EXERCISE|Bench press
SET|6-8|40 kg total|RIR 2
REST|120

CARDIO|Easy run
TYPE|run
MODE|summary
DURATION|15
INTENSITY|easy
[/FITLOG]
```

This is a format example, not a training plan.

## More help

- [User guide](docs/USER-GUIDE.md): setup, backups, restore options and troubleshooting
- [Changelog](CHANGELOG.md) and [all releases](https://github.com/paul-18/CoachLoop/releases)
- [Report a bug or suggest an idea](../../issues). Include your device and steps to reproduce, but no backups or training data.

## Updates

The latest release on `main` is **v251**. GitHub Pages publishes from `main` after the release workflow passes.

- **How to use the app** is new in Settings, under **The app**. It explains the most common things in short steps, with small pictures of the real buttons, and you can search it.
- **Show me where** opens the real screen and puts a ring around what to tap, one step at a time. Workouts are practiced on sample data, so your own log is not touched.
- **Start practice** is a one-minute workout for anyone new.
- **Every part of Coach** has its own steps: your next workout, a week of workouts, asking about your results, your gym, what your AI sees, all options, templates, photos, and what to do when a paste does not work.
- **Tap the flame** on Today for your streak on a calendar: the days you trained, and for each week a flame (full), a snowflake (frozen) or a pause sign.
- **Freeze:** 4 full weeks at your goal earn one, and you can save 2. If a week goes wrong, one freeze saves that whole week by itself. You can also pick a week ahead to freeze; if you reach your goal anyway, you keep the freeze.
- **Pause:** for rest, being sick or being away. Tap the first and last day, in the past or ahead. If a freeze had saved that week, you get it back.
- **Away for part of a week?** Your goal for that week gets smaller, never below half: with a goal of 4 and 3 or 4 days away, 2 workouts make a full week. Away 5 days or more, and the week cannot break your streak. Workouts while away always count.
- **Today** says when a freeze was used or earned, and **I’m back** ends a pause early.
- **The ? next to "Your streak"** explains all of it in a few lines.
- **Your past weeks** are counted with the same rules, so your streak may be higher than before. It is never lower.
- **Not showing right?** is a new choice under an exercise's `⋯`. Pick how you log it: weight and reps, bodyweight reps, hold for time, distance and load, time and distance, time only, or just tick it off. The app remembers it for that exercise. If you already logged something that would be lost, that choice is greyed out.
- **Dead hangs, planks and other holds** in a pasted plan open with seconds and a timer, even when your AI wrote them like a sled. The guide for your AI now says how to write them.
- **How hard was the last set?** shows for 12 seconds and then leaves. "Add effort" no longer stays under each exercise. You can still add it inside the exercise, under **Effort**.
- **Music:** the rest beep now asks your iPhone to play along with your music instead of stopping it. With the sound off, the app does not touch your phone's audio.
- **Exercise list:** an exercise you changed is listed once, not twice.
- **Intervals built from a plan** keep the whole time: "2 min 30 sec" is 2:30 and "1 h 30 min" is an hour and a half. Before, the second part was dropped.
- **A goal like "Row 5k"** follows your rowing. Before, it was measured against your runs.
- **"Bodyweight + 25 lb total"** in a pasted plan is 25 lb on top of your body. Before, it was read as 25 lb in all.
- **HYROX:** if you tap Done on the last part too early, Undo within 30 seconds keeps the clock going with no time lost. Before, the clock came back stopped.
- **Pasting a plan** points out a distance or time that looks like metres or seconds, such as 800 km of swimming. It is still read as written, so you decide.
- **A note that mentions [/FITLOG]** no longer cuts off the exercises after it.
- **Very long pastes** full of empty lines no longer freeze the screen.
- **Undo** after removing an interval round is fine with a double tap. Before, the second tap showed an error, though nothing was lost.
- **Damaged backups** are refused in the preview with a clear message, or merged safely. Before, the message could come only after you chose to restore.
- **Mobility moves** have a small play button left of the name during a workout. It searches YouTube for that move with the word "form".
- **Tap an exercise's picture** and there is now a **Watch form on YouTube** button under the steps. An exercise without a picture has the same link under its `⋯`.
- **Swap an exercise in the middle of a superset** and the app still knows which round you are in: the right set is next, rest comes after the round, and the line above the set is true. Before, the new exercise started again at round one.
- **Superset with…** keeps the exercise you are on in the same place on the screen. Before, it could slide off the top when another superset moved under it.
- **Today** counts sets the same as the workout after a swap. Before, the set that moved was counted twice.
- **History** says "Swapped", not "Skipped", for sets that moved to another exercise.
- **Pasting a week** no longer calls fewer reps or less weight "progressed": it says "lower", or "changed" when it is a mix. Supersets show A1 and A2 there too.
- **Repeat a workout** where you swapped an exercise because the gym was busy: its superset now comes back side by side. Before, another exercise could end up in between.
- **Move up and Move down** next to a swapped exercise always move one visible step. Before, a tap could seem to do nothing.
- **Small messages** no longer block a button under them, such as Remove right after "Start line saved".
- **Superset with…** in an exercise's ⋯ menu lists every other exercise in the workout. Tap one: it moves next to this one, and they become A1 and A2.
- **Add to superset…** adds a third or more.
- **Already paired?** The list says what happens first: a pair comes along whole, or the one you pick leaves its superset.
- **Undo** puts the order and the pairs back, and keeps any set you logged.
- **C2 Rower** keeps its name. 2.17 took "C2" for a superset label.
- **Supersets of three** that name each other in turn are kept together.
- **"1. Barbell Row"** finds your Barbell Row even if an older paste saved the name with the number.
- **RPE one column late** is saved as the target effort, not as a note.
- **A table** that starts with the FITLOG tag is read.
- **No mixed messages**: a pair found from A1 and A2 is no longer also called lost.
- **3x5** is read as three sets of 5.
- **One odd word** such as TOP or "moderate" no longer costs the whole set. The set stays and the word goes to the notes.
- **Supersets** that name the other exercise are paired. If a pair is lost, the preview says so.
- **"A1. Barbell Row"** is read as Barbell Row, so its history is found. A1 with A2 becomes a superset. Your own exercises with a number in front keep it.
- **A cut-off day** in a week of plans costs only that day. The others can be saved, and the preview names the one that is missing.
- **Also read**: tables, extra \ marks, [END FITLOG], [FITLOG], "January 2, 2027", a missing date (today is used) and "REST 2-3 min" (the longer one is used).
- **Plain words**: the preview says "1 set was left out" and quotes the line. When it had to interpret something, it says how under "How it was read".
- **One short line above the next set**, such as "Then straight to A2, no rest." or "Straight from A1, no rest. Then rest 60s."
- **One rest for the pair.** The last exercise shows it, such as "60s after both". Changing it changes it for every exercise in the superset.
- **The longest rest counts.** Before, a 0 on the last exercise meant no rest at all. If all of them are 0, there is still no rest.
- **"2 more sets"** in place of "Show all 3 sets", so it is clear that the later sets are still there.
- **Pairing by hand** now says "Paired. One set of each, then rest."
- **The import preview** shows A1 and A2, and a week of plans says how many supersets each day has.
- **Plates** now show the weight of the set that is next. Before, a skipped warm-up kept its own plates there, such as 25 lb per side next to a 135 lb set.
- **At the end of a superset** the page no longer jumps back up to the skipped warm-up, away from the "How hard was the last set?" question.
- **Drop sets in a superset** now follow straight on. Before, the partner and a rest came first.
- **A warm-up you left behind** no longer takes over a superset. Before, one exercise ran through all its sets before the other started, and the next set could be out of sight.
- **Doing the second exercise first** no longer makes the rest bar name one exercise while the page marks the other.
- **An exercise between the two halves** of a pasted superset now waits until the superset is done.
- **Import preview** shows every rep count of last time, such as "3 × 8-10", so "+2 reps" beside it makes sense.
- **Set it** in Progress, Body, under the weight graph. Pick a date. The starting weight is filled in from your trend, and you can type your own. A goal weight is optional.
- **Weight graph:** a dashed line at your starting weight, a dotted line at your goal, and "2.3 lb down since Dec 3" above it. The change comes from your trend, not from one weigh-in. A goal too far away to fit is written under the graph.
- **Since card** on Progress, Overview: up to four boxes with before, now and the change. Bodyweight and waist come first, then the lifts and tests your goals name, in your goal order. A box shows only with a real result on both sides.
- **For your AI:** one line under your goals, such as "Since start line 2026-12-03: bodyweight 183.4 → 181.1 lb".
- **Hide the card** in Modify Progress. **Remove** has Undo for 5 seconds and never deletes a weigh-in.
- **What your AI reads:** a set planned at RPE 7 and only ticked now says "reps and load as planned" and "Effort: NOT RECORDED". Older workouts get this too, because it is worked out when you copy.
- **When you wrote an effort down,** it stands beside its target, with a line such as "Effort recorded on 1 of 3 working sets".
- **One question after the last set:** "How hard was the last set?" It shows for 5 seconds, only when the plan had an RPE or RIR. **Add effort** stays under the exercise if you miss it.
- **Supersets** ask when both exercises are done, A1 and then A2.
- **+5 lb:** the hint stays away when your last set was harder than planned, and says so when the effort wasn't recorded.
- **History:** "Harder than planned" and "Reps and load as planned" are new. "As prescribed" now also looks at effort.
- **Weigh-ins:** saving one onto a day that already has one now says what it replaced, with **Undo** for 5 seconds.
- **Runs with intervals:** **Change intervals**, or switching to Outside or Treadmill, asks first when your run clock was started.
- **Times look the same everywhere:** 24 min, 26:30 or 25 sec. No more "26.5 min" or "0.42 min".
- **HYROX:** the parts now add up to the total, and choosing only some parts is no longer called "Modified setup".
- **Holds without a weight** show only the time, like "40 sec".
- **Plans:** a plan the app named after its day gets the new day's name when you move it. A name you typed stays.
- **Skipped workouts:** changing the date no longer asks for the day you trained.
- **Weight lifted** is a whole number everywhere.
- **Swap list:** exercise names have capitals like in the rest of the app.
- **Rest bar:** a long exercise name gets shorter, so the set and reps always show.
- **Very large text:** wide "Add" buttons in Settings go onto two lines instead of past the edge.
- **HYROX running counts everywhere:** the kilometers you run in a HYROX are now in **This week**, **Cardio**, the 7-day run card, the month summary and **Activity history**. Before, only the year card had them, so the numbers did not match.
- **One line per HYROX:** lists show "HYROX runs" once, with the total, not eight runs of 1 km.
- **Pace** still leaves HYROX out, because those times include the way to each station. Sleds, rowing and the other stations stay with your HYROX result.
- **Supersets move together:** **Do later**, **Move up** and **Move down** take the whole pair, still A1 and A2. Before, one half moved and another exercise could land in between.
- **Inside the pair:** **Move down** on A1, or **Move up** on A2, swaps the two.
- **Other exercises** step over a superset, never into the middle of it.
- **Your gym's equipment:** typing "Bike rack" in **Anything else?** no longer switches on Bike too. If that happened to you, open the gym and tap the extra button off.
- **Coach:** the page always shows the equipment that is really copied, also when you typed your own under **All options**.
- **Combining a backup:** a gym you changed on the other copy stays picked, with its new contents.
- **Set menu:** a small arrow shows when more lines are below, and every line has an icon.
- **Rest bar:** the next set reads "45 sec" and "1 rep", not "45 sec reps" and "1 reps".
- **Your own activities:** typing a name you already have, such as "KAYAKING", uses that button, keeps its name and shows its distance box.
- **Progress → Cardio:** something you only tick off no longer gives a "no time" warning. With only HYROX logged, the page says so.
- **Repeating a run:** the closed card shows its distance again, and a run whose clock is going says **Already started**.
- **Progress:** with every section turned off, Overview says so. It was an empty page.
- **Demo:** the demo bar stays in place when you open a menu, and City gym is picked.
- **Coach on one page:** pick the last **7, 14, 30 or 60** days for **My next workout** and **A week of workouts** right on the page. It was hidden, with only 7 and 14.
- **Shorter Coach page:** slimmer rows, so **Copy for AI** stays in sight on an iPhone 17.
- **More gym equipment:** 12 new choices, such as EZ bar, trap bar, Smith machine and SkiErg, in four small groups.
- **Your own notes for a gym:** for example "Busy after 5 pm". They go to your AI with the equipment. **Anything else?** is still there for other equipment.
- **Restoring a backup:** older messages go away when the restore window opens. They could cover **Cancel**.
- **Set menu:** **Remove set** always stays in view at the bottom. On a finished set you had to scroll to find it.
- **Pictures:** while a drawing loads you see letters, not a white box.
- **Today:** a split workout you add to Today is shown once, not twice. The split card comes back after that workout.
- **Progress → Cardio:** with nothing logged yet, **Log an activity** opens the list on Today.
- **Coach:** under **Talk about my results**, the time choices fit in two rows.
- **Adding an exercise:** "Last: 1 reps" now says "1 rep".
- **Keep for next time?** When a workout you started from one of your templates went heavier, or got extra sets, a card under **Session saved** shows it, such as "180 → 185 lb". Untick what you don't want and tap **Keep**: the template starts there next time. **Not now** changes nothing, and **Undo** is there for five seconds. Workouts and plans from your AI chat are never asked about.
- **New opening:** a small dumbbell grows and gets its plates while the app starts, in under a second. With **Reduce Motion** on, nothing moves.
- **One exercise, one history:** when your log has the same exercise under two names, such as "Back Squat" and "Barbell Back Squat", **Settings → Muscles and names** asks if they are the same. **Count as one** puts their history and records together; **Keep apart** never asks again. Saved workouts keep their own names, and it can be undone.
- **More pictures:** short names such as Squat, Leg Curl, Lunges and Shoulder Press show the closest drawing instead of letters. Only the drawing is shared; names, history and records stay as they are.
- **Two workouts in one day:** **Today** lists each one with the muscles for the whole day. Tap one to open it in History.
- **Better than last time?** After you finish, the **Session saved** card has one line per exercise against the last time you did it: "+5 lb", "+2 reps" or "Same". Less than last time is simply left out.
- **Your year in one card:** under the year map in **Progress**, one picture with your training days, sets, best month, heaviest lift, longest run and what you did most. Share it or save it.
- **Pick muscles, get a workout:** **Today → Log something → Pick muscles**. Tap muscles on the body and get exercises you already do, with your last weights. A muscle you have never trained gets a usual exercise with the weight left empty.
- **Very large text:** the numbers on the **Session saved** card stay inside their boxes.
- **Today:** the "Remove starter plan" card goes away once you have trained and no starter workout is left.
- **Year map:** on January 1 it opens on your last year of training, not on an empty new year.
- **Easier to read:** the small "Completed" label in an opened activity in History is brighter.

See the [v251 release notes](docs/releases/V251-UPDATE-NOTES.md) and the [v225 notes](docs/releases/V225-UPDATE-NOTES.md) for details.

<details>
<summary><b>For developers</b></summary>

Use Node 24 and the pinned pnpm version from `package.json`. From the repository root, run `npx --yes pnpm@11.25.0 install --frozen-lockfile`, then `npx --yes pnpm@11.25.0 exec playwright install webkit` once and `npx --yes pnpm@11.25.0 run dev` for local development. Before publishing, run `npx --yes pnpm@11.25.0 run release:check`. Local backups contain private data; keep them out of commits. The current upload procedure is [UPDATE-INSTRUCTIONS.txt](UPDATE-INSTRUCTIONS.txt); release-specific instructions are linked from [docs/README.md](docs/README.md).

For repository owners, see [upload and cleanup instructions](UPDATE-INSTRUCTIONS.txt).

[Documentation archive](docs/README.md): release notes, testing and maintenance records.

</details>

## Disclaimer

Coach Loop is a logging tool, not medical advice or a replacement for a qualified coach. AI-written workouts can be wrong, so use your judgment and ask a professional about injuries or health concerns.

No reuse license is provided. The code is public to read, but that does not grant permission to reuse or redistribute it. Created using AI.
