# Changelog

## v251 — release

- **How to use the app** is new in Settings, under **The app**. It explains the most common things in short steps, with small pictures of the real buttons, and you can search it.
- **Show me where** opens the real screen and puts a ring around what to tap, one step at a time. Workouts are practiced on sample data, so your own log is not touched.
- **Start practice** is a one-minute workout for anyone new.
- **Every part of Coach** has its own steps: your next workout, a week of workouts, asking about your results, your gym, what your AI sees, all options, templates, photos, and what to do when a paste does not work.

## v250 — release

- **Tapping Save twice** on a pause or a freeze saves it once and stays where you are. Before, the second tap could open the training calendar or another tab.
- **A planned freeze that was already used** by an earlier week no longer shows a snowflake. The list says “No freeze left for it”, so you know that week is not covered.
- **Freezes set aside are mentioned**, so “1 freeze ready” and “You have 2 freezes” make sense together.
- **A pause in another week** says “That week can’t break your streak” instead of “This week”.

## v249 — release

- **Tap the flame** on Today for your streak on a calendar: the days you trained, and for each week a flame (full), a snowflake (frozen) or a pause sign.
- **Freeze:** 4 full weeks at your goal earn one, and you can save 2. If a week goes wrong, one freeze saves that whole week by itself. You can also pick a week ahead to freeze; if you reach your goal anyway, you keep the freeze.
- **Pause:** for rest, being sick or being away. Tap the first and last day, in the past or ahead. If a freeze had saved that week, you get it back.
- **Away for part of a week?** Your goal for that week gets smaller, never below half: with a goal of 4 and 3 or 4 days away, 2 workouts make a full week. Away 5 days or more, and the week cannot break your streak. Workouts while away always count.
- **Today** says when a freeze was used or earned, and **I’m back** ends a pause early.
- **The ? next to "Your streak"** explains all of it in a few lines.
- **Your past weeks** are counted with the same rules, so your streak may be higher than before. It is never lower.

## v248 — release

- **Not showing right?** is a new choice under an exercise's `⋯`. Pick how you log it: weight and reps, bodyweight reps, hold for time, distance and load, time and distance, time only, or just tick it off. The app remembers it for that exercise. If you already logged something that would be lost, that choice is greyed out.
- **Dead hangs, planks and other holds** in a pasted plan open with seconds and a timer, even when your AI wrote them like a sled. The guide for your AI now says how to write them.
- **How hard was the last set?** shows for 12 seconds and then leaves. "Add effort" no longer stays under each exercise. You can still add it inside the exercise, under **Effort**.
- **Music:** the rest beep now asks your iPhone to play along with your music instead of stopping it. With the sound off, the app does not touch your phone's audio.
- **Exercise list:** an exercise you changed is listed once, not twice.

## v247 — release

- **Intervals built from a plan** keep the whole time: "2 min 30 sec" is 2:30 and "1 h 30 min" is an hour and a half. Before, the second part was dropped.
- **A goal like "Row 5k"** follows your rowing. Before, it was measured against your runs.
- **"Bodyweight + 25 lb total"** in a pasted plan is 25 lb on top of your body. Before, it was read as 25 lb in all.
- **HYROX:** if you tap Done on the last part too early, Undo within 30 seconds keeps the clock going with no time lost. Before, the clock came back stopped.
- **Pasting a plan** points out a distance or time that looks like metres or seconds, such as 800 km of swimming. It is still read as written, so you decide.
- **A note that mentions [/FITLOG]** no longer cuts off the exercises after it.
- **Very long pastes** full of empty lines no longer freeze the screen.
- **Undo** after removing an interval round is fine with a double tap. Before, the second tap showed an error, though nothing was lost.
- **Damaged backups** are refused in the preview with a clear message, or merged safely. Before, the message could come only after you chose to restore.
- **For developers:** the development server is only reachable from your own computer, and the build tools are updated.

## v246 — release

- **Mobility moves** have a small play button left of the name during a workout. It searches YouTube for that move with the word "form".
- **Tap an exercise's picture** and there is now a **Watch form on YouTube** button under the steps. An exercise without a picture has the same link under its `⋯`.

## v245 — release

- **Swap an exercise in the middle of a superset** and the app still knows which round you are in: the right set is next, rest comes after the round, and the line above the set is true. Before, the new exercise started again at round one.
- **Superset with…** keeps the exercise you are on in the same place on the screen. Before, it could slide off the top when another superset moved under it.
- **Today** counts sets the same as the workout after a swap. Before, the set that moved was counted twice.
- **History** says "Swapped", not "Skipped", for sets that moved to another exercise.
- **Pasting a week** no longer calls fewer reps or less weight "progressed": it says "lower", or "changed" when it is a mix. Supersets show A1 and A2 there too.

## v244 — release

- **Repeat a workout** where you swapped an exercise because the gym was busy: its superset now comes back side by side. Before, another exercise could end up in between.
- **Move up and Move down** next to a swapped exercise always move one visible step. Before, a tap could seem to do nothing.
- **Small messages** no longer block a button under them, such as Remove right after "Start line saved".

## v243 — release

- **Superset with…** in an exercise's ⋯ menu lists every other exercise in the workout. Tap one: it moves next to this one, and they become A1 and A2.
- **Add to superset…** adds a third or more.
- **Already paired?** The list says what happens first: a pair comes along whole, or the one you pick leaves its superset.
- **Undo** puts the order and the pairs back, and keeps any set you logged.

## v242 — release

- **C2 Rower** keeps its name. 2.17 took "C2" for a superset label.
- **Supersets of three** that name each other in turn are kept together.
- **"1. Barbell Row"** finds your Barbell Row even if an older paste saved the name with the number.
- **RPE one column late** is saved as the target effort, not as a note.
- **A table** that starts with the FITLOG tag is read.
- **No mixed messages**: a pair found from A1 and A2 is no longer also called lost.

## v241 — release

- **3x5** is read as three sets of 5.
- **One odd word** such as TOP or "moderate" no longer costs the whole set. The set stays and the word goes to the notes.
- **Supersets** that name the other exercise are paired. If a pair is lost, the preview says so.
- **"A1. Barbell Row"** is read as Barbell Row, so its history is found. A1 with A2 becomes a superset. Your own exercises with a number in front keep it.
- **A cut-off day** in a week of plans costs only that day. The others can be saved, and the preview names the one that is missing.
- **Also read**: tables, extra \ marks, [END FITLOG], [FITLOG], "January 2, 2027", a missing date (today is used) and "REST 2-3 min" (the longer one is used).
- **Plain words**: the preview says "1 set was left out" and quotes the line. When it had to interpret something, it says how under "How it was read".

## v240 — release

- **One short line above the next set**, such as "Then straight to A2, no rest." or "Straight from A1, no rest. Then rest 60s."
- **One rest for the pair.** The last exercise shows it, such as "60s after both". Changing it changes it for every exercise in the superset.
- **The longest rest counts.** Before, a 0 on the last exercise meant no rest at all. If all of them are 0, there is still no rest.
- **"2 more sets"** in place of "Show all 3 sets", so it is clear that the later sets are still there.
- **Pairing by hand** now says "Paired. One set of each, then rest."
- **The import preview** shows A1 and A2, and a week of plans says how many supersets each day has.

## v239 — release

- **Plates** now show the weight of the set that is next. Before, a skipped warm-up kept its own plates there, such as 25 lb per side next to a 135 lb set.
- **At the end of a superset** the page no longer jumps back up to the skipped warm-up, away from the "How hard was the last set?" question.

## v238 — release

- **Drop sets in a superset** now follow straight on. Before, the partner and a rest came first.
- **A warm-up you left behind** no longer takes over a superset. Before, one exercise ran through all its sets before the other started, and the next set could be out of sight.
- **Doing the second exercise first** no longer makes the rest bar name one exercise while the page marks the other.
- **An exercise between the two halves** of a pasted superset now waits until the superset is done.
- **Import preview** shows every rep count of last time, such as "3 × 8-10", so "+2 reps" beside it makes sense.

## v237 — release

- **Set it** in Progress, Body, under the weight graph. Pick a date. The starting weight is filled in from your trend, and you can type your own. A goal weight is optional.
- **Weight graph:** a dashed line at your starting weight, a dotted line at your goal, and "2.3 lb down since Dec 3" above it. The change comes from your trend, not from one weigh-in. A goal too far away to fit is written under the graph.
- **Since card** on Progress, Overview: up to four boxes with before, now and the change. Bodyweight and waist come first, then the lifts and tests your goals name, in your goal order. A box shows only with a real result on both sides.
- **For your AI:** one line under your goals, such as "Since start line 2026-12-03: bodyweight 183.4 → 181.1 lb".
- **Hide the card** in Modify Progress. **Remove** has Undo for 5 seconds and never deletes a weigh-in.

## v236 — release

- **What your AI reads:** a set planned at RPE 7 and only ticked now says "reps and load as planned" and "Effort: NOT RECORDED". Older workouts get this too, because it is worked out when you copy.
- **When you wrote an effort down,** it stands beside its target, with a line such as "Effort recorded on 1 of 3 working sets".
- **One question after the last set:** "How hard was the last set?" It shows for 5 seconds, only when the plan had an RPE or RIR. **Add effort** stays under the exercise if you miss it.
- **Supersets** ask when both exercises are done, A1 and then A2.
- **+5 lb:** the hint stays away when your last set was harder than planned, and says so when the effort wasn't recorded.
- **History:** "Harder than planned" and "Reps and load as planned" are new. "As prescribed" now also looks at effort.

## v235 — release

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

## v234 — release

- **HYROX running counts everywhere:** the kilometers you run in a HYROX are now in **This week**, **Cardio**, the 7-day run card, the month summary and **Activity history**. Before, only the year card had them, so the numbers did not match.
- **One line per HYROX:** lists show "HYROX runs" once, with the total, not eight runs of 1 km.
- **Pace** still leaves HYROX out, because those times include the way to each station. Sleds, rowing and the other stations stay with your HYROX result.

## v233 — release

- **Supersets move together:** **Do later**, **Move up** and **Move down** take the whole pair, still A1 and A2. Before, one half moved and another exercise could land in between.
- **Inside the pair:** **Move down** on A1, or **Move up** on A2, swaps the two.
- **Other exercises** step over a superset, never into the middle of it.

## v232 — release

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

## v231 — release

- **Coach on one page:** pick the last **7, 14, 30 or 60** days for **My next workout** and **A week of workouts** right on the page. It was hidden, with only 7 and 14.
- **Shorter Coach page:** slimmer rows, so **Copy for AI** stays in sight on an iPhone 17.
- **More gym equipment:** 12 new choices, such as EZ bar, trap bar, Smith machine and SkiErg, in four small groups.
- **Your own notes for a gym:** for example "Busy after 5 pm". They go to your AI with the equipment. **Anything else?** is still there for other equipment.
- **Restoring a backup:** older messages go away when the restore window opens. They could cover **Cancel**.

## v230 — release

- **Set menu:** **Remove set** always stays in view at the bottom. On a finished set you had to scroll to find it.
- **Pictures:** while a drawing loads you see letters, not a white box.
- **Today:** a split workout you add to Today is shown once, not twice. The split card comes back after that workout.
- **Progress → Cardio:** with nothing logged yet, **Log an activity** opens the list on Today.
- **Coach:** under **Talk about my results**, the time choices fit in two rows.
- **Adding an exercise:** "Last: 1 reps" now says "1 rep".

## v229 — release

- **Keep for next time?** When a workout you started from one of your templates went heavier, or got extra sets, a card under **Session saved** shows it, such as "180 → 185 lb". Untick what you don't want and tap **Keep**: the template starts there next time. **Not now** changes nothing, and **Undo** is there for five seconds. Workouts and plans from your AI chat are never asked about.
- **New opening:** a small dumbbell grows and gets its plates while the app starts, in under a second. With **Reduce Motion** on, nothing moves.

## v228 — release

- **One exercise, one history:** when your log has the same exercise under two names, such as "Back Squat" and "Barbell Back Squat", **Settings → Muscles and names** asks if they are the same. **Count as one** puts their history and records together; **Keep apart** never asks again. Saved workouts keep their own names, and it can be undone.
- **More pictures:** short names such as Squat, Leg Curl, Lunges and Shoulder Press show the closest drawing instead of letters. Only the drawing is shared; names, history and records stay as they are.
- **Two workouts in one day:** **Today** lists each one with the muscles for the whole day. Tap one to open it in History.

## v227 — release

- **Pick muscles** no longer offers the same exercise twice under two names, such as "Back Squat" and "Barbell Back Squat". You get the name you used last, with your last weights.

## v226 — release

- **Quick taps on the body picture all count.** Tapping two muscles quickly used to lose the first one, in **Pick muscles** and on the muscle map in **Progress**.
- **Pick muscles:** all muscle names show until you pick one, so there is no empty space. Names stay in place while you pick, so you no longer hit the wrong one.
- **Weekly goal:** a streak of zero is no longer mentioned.

## v225 — release

- **Better than last time?** After you finish, the **Session saved** card has one line per exercise against the last time you did it: "+5 lb", "+2 reps" or "Same". Less than last time is simply left out.
- **Your year in one card:** under the year map in **Progress**, one picture with your training days, sets, best month, heaviest lift, longest run and what you did most. Share it or save it.
- **Pick muscles, get a workout:** **Today → Log something → Pick muscles**. Tap muscles on the body and get exercises you already do, with your last weights. A muscle you have never trained gets a usual exercise with the weight left empty.
- **Very large text:** the numbers on the **Session saved** card stay inside their boxes.

## v224 — release

- **Today:** the "Remove starter plan" card goes away once you have trained and no starter workout is left.
- **Year map:** on January 1 it opens on your last year of training, not on an empty new year.
- **Easier to read:** the small "Completed" label in an opened activity in History is brighter.

## v223 — release

- **A fuller Today:** between workouts, **Do one again** starts one of your last two with one tap, and **Last week** shows what you did until you train this week. After training, Today shows the muscles you worked and what has had a rest.
- **A calmer Today:** with a plan for today, the log button is right below it, a long list of plans shows two and **Show more**, and templates stay closed.
- **Says why:** next to **+5 lb** you read "You got every rep last time", and a record says what it is for, such as "Heaviest Back Squat".
- **Progress:** sets per muscle with a weekly target you can change, and a map of all training days in the year under the calendar.
- **How to:** tap the picture of an exercise for two or three short tips.

## v222 — release

- **While you train:** small messages never cover **Finish workout**, and a weight at least three times your best, such as 1750 for 175, is asked about once. So is an impossibly fast run.
- **After a workout:** a workout without a name is called after what you did, and the saved card gives each activity its own line, so yoga's minutes are never added to a run.
- **Easier to read:** sleds, rows and swims are in metres, Progress uses the same weekly goal as Today, and long lift charts show the year.

## v221 — release

- **After a quiet week:** seven days after your last workout, Today shows how long it has been, a kind word, your usual activities and your last workouts. **Again** starts one of them; the X hides the card until after your next workout.
- **Messages at the bottom:** small messages such as **Undo** now show at the bottom of the screen and no longer cover the title.
- **Muscle map:** muscles with only a few sets are brighter and easier to see.

## v220 — release

- **While you train:** typing with the phone sideways no longer hides behind the bars, **Return to planned** gives the whole plan back, and a double tap on **Undo** takes off one round, not two.
- **Weights:** kg weights stay exactly what you typed, and bodyweight on Progress follows your unit.
- **Pasted plans:** lifts are never dropped from a mixed plan, and times such as **AMRAP 7:30**, pairs such as **A1 and A2** and commas such as **82,5 kg** are read correctly.
- **Backups:** bringing back deleted things twice no longer makes copies, and removed gyms come back too.
- **Offline:** if the first download breaks off, the app tries again by itself.

## v219 — release

- **CrossFit clock:** the time is bigger and in the middle of the screen. Sideways, it sits on the left with the moves beside it, and stays in view while a long list scrolls.
- **Share card:** the switches for total volume, muscle map, top lift and the date are now under **More options**, which says how many are hidden.
- **Example log:** six weeks instead of two, with goals at different stages, tests, body weight and a weekly streak.

## v218 — release

- **New female figure:** a clearer drawing in **Settings → Colors and pictures → Body picture**, also on the share card.
- **Forearms** are on the muscle map. Wrist curls, hangs and carries count fully; rows, pull-ups, deadlifts and hammer curls count half.
- **Muscle color:** the muscles now follow your app color. Prefer the old gold, or another color? Pick it in **Settings → Colors and pictures**; the rest of the app stays as it is.

## v217 — release

- **Undo** stays for five seconds, everywhere.
- **While you train:** tapping beside an open menu no longer presses what is underneath, typing in a set no longer ends your rest, and Today shows the numbers you typed for the next set.
- **History and Progress:** sets done before a swap are counted, short sleds show seconds and metres, and skipped workouts show the words you tapped.
- **Sideways:** small windows stay above the keyboard, and turning the phone keeps what you typed.
- **Sharing a card** sends only the picture, without a grey file beside it.

## v216 — release

- **Smaller arrow beside the set number:** it is now tiny and sits a little further from the number, so the number and a target such as **@8-9** are easier to read. Tapping the number opens the same menu.

## v215 — release

- **What's new:** **Settings → About and updates** says in one short line each what the last three updates did, with a link to all updates on GitHub.
- **Using it in Safari?** On an iPhone or iPad, Today shows how to add Coach Loop to your Home Screen. The X closes it for good, and you can keep using the browser.

## v214 — release

- **Set numbers open a menu:** the set you are on now has a small arrow beside its number, so it is easier to see.
- **One tip, once:** the first workout after this update says **Tap a set number for warm-up, skip or a note.** Close it with the X, or tap a set number, and it does not come back.

## v213 — release

- **Finished by mistake?** **Undo and keep training** is on the **Session saved** card. The workout opens again with the same ticks.
- **Pasting a week** shows how long and how far each run is, warns about numbers that look like a slip, and says which workout is cut off.
- **Use only the backup** names a workout that is still open before it is removed.
- **Erasing twice** keeps the fuller recovery copy, and training afterwards no longer removes it.

## v212 — release

- **Sleds, drags and carries:** **How hard was it?** now shows for about 5 seconds after the last set, with a wheel that empties, then leaves by itself. Tap a word to answer, or the wheel to close it. Missed it? Open the activity again.
- **iPhone icon:** green to the edges, without the black border. An app already on your Home Screen usually keeps its old icon.

## v211 — release

- **Scrolling a workout:** putting a finger on a set number and sliding no longer opens its menu. Tap it to open. The **⋯** menus work the same way.
- **Sleds, drags and carries** ask **How hard was it?** once, after the last set. The sets fold away and the question stays until you answer. **More details** is below the sets.
- **Shorter version number:** the app says 2.5. The full number is in **Settings → About and updates**, and a waiting update just says **New update**.

## v210 — release

- **Only what you did is saved:** type just the time for a planned run and the planned distance is no longer saved as if you did it, or the other way round. The same goes for intervals you changed or skipped, for **Finish workout**, and for **Copy as FITLOG**. Type nothing and it still counts as done as planned.
- **The button tells the truth:** **Mark activity complete** shows the numbers it is about to save.
- **Your AI hears about unfinished work:** a time, distance or set you typed but never ticked off is now in the summary, marked as not ticked. A finished activity that went differently also shows the plan.

## v209 — release

- **Several workouts, one copy:** when you ask your AI for the next few workouts or for templates, it is now told to put them all in one box, labelled (FITLOG 1), (FITLOG 2) and so on. Copy once, paste once, and Coach Loop finds each one. This works in a new chat and in one you already have.
- **Asking again:** **Copy message for AI** and the plan and photo requests also ask for one box when there is more than one workout.

## v208 — release

- **Merging two copies** keeps your later choice for each setting. Making a backup no longer makes a whole page of settings look newer.
- **Damaged backups:** a backup with an unreadable part is refused with a clear message, instead of losing that part quietly.
- **Copy FITLOG** says when heart rate, climb or pace stay behind. In a plan, a skipped activity is left out and named.
- **Typed and pasted text:** "30 sec" is 30 seconds, ".5 km" is half a kilometre, rests inside sets land in the right place, and boards such as 21-15-9 are read without "for time".
- **Small fixes:** very long workouts still make a picture, and erasing an empty log no longer claims a copy was kept.

## v207 — release

- **Supersets:** warm-ups come first and no longer count as rounds, so the exercises take turns properly. A folded partner opens by itself, and changing an old workout in History no longer moves the page.
- **Undo** after "Returned to planned workouts" can no longer leave two workouts open at once.
- **Goals** only count finished workouts.
- **Hold timer:** typing 45 for a "30 sec/side" plank keeps the countdown and both sides. Typing a note no longer pulls the page back to the timer.
- **Add weight** and **Add help** on a bodyweight set now leave the cursor in the new box, so what you type goes in.
- **Small fixes:** FITLOG reads a hold such as 0:05, kg logs get kg for sleds, and text boxes are full size on a computer.

## v206 — release

- **FITLOG forgives small slips** by an AI chat: "5 reps", "135 pounds", "@8", "2 RIR", "90 sec" and extra bars at the end of a line. Anything that could mean two things is still refused.
- **Repeats keep their easy part:** "12 x 1 min hard / 1 min easy" makes 12 of each, not one easy minute at the end.
- **CrossFit workouts** open again exactly as you saved them, even with a move such as "Row for time".
- **Effort boxes** only take a number from 1 to 10. Bodyweight, waist, set effort and HYROX boxes take a comma, such as 82,5.
- **Goals and plans:** "sub 4 marathon" means hours, a mile counts as a mile, and "8 per side" is compared the right way.

## v205 — release

- **Supersets** follow you: tick a set and the page moves to the partner, then back up. Finished sets now stay on screen in both exercises.
- **Lifts page:** put the chart, best lifts, muscles and tests in the order you like with "Change order".
- **Today with nothing planned** has one button, "Log something", that holds everything.
- **Coach:** "Your goals" is the same size as the rest. If a paste does not work, there is one message to copy and send to your AI.
- **Sharing lifting** opens on the square picture.

## v204 — release

- **A workout you never planned** no longer says "Changed from plan" when you finish it.
- **The summary for your AI** says "target" for numbers filled in from last time, and "planned" only when there was a plan.

## v203 — release

- **Pasting a gym board** keeps short names such as T2B, C2B and C&J. They used to disappear.
- **"20:00 cap", "3 RDS", "AMRAP10" and "5RFT"** are read the way boards write them.
- **FITLOG loads** can be written as "1,000 lb" or "42,5 kg".

## v202 — release

- **CrossFit:** "1,000 m row" stays 1000 m, and a workout board from your AI is read even when it picks another type.
- **Side planks** have sets and the hold timer. They used to ask for kilometres.
- **Changing an old activity** from History no longer adds a button for it.
- **A CrossFit result saved without a time** can be changed from History.
- **Small fixes:** clearer counts when you import a week, no empty exercise in Muscles, and no false "changed" note when you combine the same backup.

## v201 — release

- **A photo of a workout board** becomes a workout: copy a request, send it with your photo to any AI chat, paste the answer.
- **Planks, hangs and wall sits** count down and save the time you held.
- **Assisted pull-ups and dips** are logged as help, never as weight lifted. FITLOG understands `40 lb assisted`.
- **One small screen for every activity,** and a HYROX screen you can read in the middle of a race.
- **Coach has one Copy for AI button,** and Cardio shows your pace.
- **Pin or hide buttons.** Goals, dates and tests are short lists on one page.
- **A weight typed once** shows in grey in the sets below. A blank workout asks what you do first.

## v200 — release

- **Undo works after discarding a workout.** The message used to vanish at once. A workout started from a plan can be brought back too, with its sets.
- **Run times:** 27:30 is read as a watch shows it, and the time is spelled out so a slip is easy to see.
- **Typing slips no longer save a different number.** A number that is too big is refused and the old one stays.
- **Undo** for swapping an exercise, skipping the sets left and adding weight. Adding weight now covers every open set.
- **Search** understands "db press", "bb row" and small typing mistakes.
- **Importing** copes with bold text, bullets and "30 min" from an AI chat.
- **Fixed:** a done set dropping out while you retype its reps, a quick run reopening on the big screen, and sets, finished workouts, goals or settings going wrong when an old backup is combined.

## v199 — release

- **Swap an exercise** with pictures, search and good swaps for that lift.
- **Make your own activity** during a workout.
- **Buttons in place of drop-down lists,** and a fresher look for the older windows.
- **Sharing** shows one activity in big numbers, includes sets logged as 8-10, and includes your CrossFit score.
- **Fixed:** goals following the wrong lift, "Cut 10 lb", commas in numbers, more pasted CrossFit, Back restarting a paused interval, a few counts, and gyms lost when merging a backup.

## v198 — release

- **Best lifts** says "6 weeks" instead of "42 days". Same length of time, easier to read.

## v197 — release

- **Coach Loop is now 2.0.** The long build number is still there, just out of the way.
- **Best lifts looks new.** Each exercise once, with its best set and how close it is to your best ever. Tap one to see its chart.
- **Share the whole workout** as one picture: every exercise, set and activity. Runs, CrossFit and HYROX can be shared too.
- **Copy your sets.** Add an exercise and tap **Last time**, or **Same as** the one above it, then change what you like.
- **Progress:** tapping Tests takes you to your tests, and the month summary keeps its X in reach.
- **Easier to read:** templates, HYROX, activity cards and the example goals.
- **Fixed:** messages hiding when the keyboard opens, 8 reps counting as "changed" on a 6-8 plan, and warm-ups counting as missed sets.

## v196 — release

- **Your own activities get a button.** Tap **New** under Log something else, type a name and it picks a picture: a racket for tennis, a mat for yoga. You can change the picture, and choose time, distance or just a tick.
- **"Other" asks what you did,** so your log says Tennis instead of Custom activity. It can keep a button for next time.
- **CrossFit:** For time, AMRAP, EMOM or Rounds, with a clock, your list of moves and a big "1 round" button. It shows what you got last time.
- **Paste a CrossFit workout** such as "20 min AMRAP: 5 pull-ups, 10 push-ups" and it fills itself in, on the CrossFit screen or in Import workout.
- **Intervals for bike, row and swim,** set up the same way as a run.
- **Rounds for grappling and water polo,** and a simple screen for Circuit, FORCE and Mobility.
- Fixed: tapping Undo in a message no longer closes the window you are in.

## v195 — release

- **See how close each goal is.** "Bench 225 lb for 5" shows your best set and a bar that moves as you log. It also works for run times, distances, rep counts, holds, days a week and body weight. A goal the app cannot measure stays as you wrote it.
- **Save your gyms.** On Coach, tap where you are training today, such as Home or Hotel. The summary for your AI then uses what that place has.
- **No weight box for bodyweight moves.** Pull-ups and push-ups only ask for reps. To add weight, tap the set number, then Add weight.
- **Rep ladders:** pick where to start, how much to go up by and where to stop, and all the sets are added at once (••• on an exercise).
- **Things you just tick off,** such as a cold plunge or foam rolling: create one and choose "Nothing, just tick it off".
- Finished exercises close to one short row. Goals and events match the rest of the app.

## v194 — release

- **Today is about the workout you're in.** The card shows the next exercise, the set, its weight and reps, and the rest counting down. Import and Ask your AI wait until you finish; Coach still has both.
- **Finish workout is shorter:** three numbers, "How hard was it?", notes and Save. Volume, date and Save as template are under More.
- **Coach options look like the rest of the app,** with round buttons and switches. So do Paste your plan, Goals, Tests, the training calendar and every on/off setting.
- **Each test is one line** with its latest result and what changed, such as "52 s faster". Tap it for a small chart and every result.
- **Goals:** tap one to change it, or drag it to reorder.
- **Fixed:** a double tap no longer unticks a set, messages no longer cover Review, "120s rest" is readable, and a weight range such as "45–50 lb" stays on one line.
- Import template and training context moved to Log something else. A new person sees one main button.

## v193 — release

- **The bar at the top stays still.** Opening the keyboard, typing a weight or a note, and closing the keyboard no longer make it jump. "Saving…" only shows if a save is really taking long.
- **Exercise search stays on screen.** The search box no longer slides off the top when the keyboard opens, and every search starts at the best match.
- **Exercise history says what you did**, such as "185 lb × 5", without "completed as prescribed" around it.
- **Offline is one small word.** Your log is always saved on this device, so the longer message is gone.
- An interval run is called "Interval run", even if you tapped Treadmill first.

## v192 — release

- **Intervals stay on the Run screen:** Tap Intervals and set warm-up, hard, easy, rounds and cool-down right there, then Start run. Effort, notes and Save are on the same screen when you finish. If the run already happened, tap "I already ran this".
- **Stopped early?** "Save what I did" keeps the intervals you finished and marks the rest as skipped.
- **Pack and sled weights follow your unit.** With kg chosen in Settings, new rucks and sled efforts no longer start in lb.
- "Offline" goes away by itself when the iPhone reports it by mistake.
- A new log no longer says "Same as this time last week" before the first workout, and a damaged bodyweight list in a backup is explained in plain words.

## v191 — release

- **The plan preview scrolls again.** With a long plan, or an exercise opened, the list was cut off and a swipe moved the whole window instead. Now the list scrolls to its last exercise while the title and Start stay put. Sideways, the whole preview scrolls and Start stays at the bottom.
- A long session cue scrolls with the list, so it can no longer squeeze the exercises out.

## v190 — release

- **Workout preview on one screen:** Each exercise is one line with its drawing, such as "3 × 8 · 135 lb · RPE 7–8". Tap it for every set, the rest and any coach cue.
- **Move a plan by tapping its date.** Copy, Save as template and Delete are behind the dots, away from Start.
- **Coming up names the exercises:** "Squat, Romanian Deadlift, Lunge +1" instead of counts that all look alike. Days within a week show the weekday.
- **Today's card is the plan:** The first four exercises with their weights, then how many more.

## v189 — release

- **Sleds log like a lift:** Every sled push, drag or carry is a row in a table: weight, metres, tick. Type straight into the boxes. The plan shows as a hint, and only appears underneath if you did something different.
- **History is one line:** Four matching sets read "4 × 20 m · 90 lb" instead of four separate cards.
- **Tank M4 and other sleds with levels:** Tap a set number and choose **Add level (Tank sled)**. The box stays hidden for everyone else, and comes back by itself when you repeat that workout or import a plan that uses levels.
- **Clearer count:** The workout header names the sled and counts its sets.
- **FITLOG:** An optional fourth `EFFORT` column holds the level, such as `EFFORT|16 m|38 lb||level 3`. Older plans read exactly as before.

## v188 — release

- **Update button works in one step:** Tapping Update on Today opens the page with the restart button. It had been landing on the main Settings list.
- **Stuck on "Offline":** iPhones sometimes keep reporting offline while the network works. Coach Loop now checks for itself, clears the label and lets you check for updates.
- **Easier to fix a hold:** Tap 50 sec and the box shows 50, so the number pad is enough.
- **Progress buttons match History and Coach.**
- **Under the hood:** The two largest code files are now eight smaller ones, and styles nothing used are gone.

## v187 — release

- **Simpler words:** "Brief" is now the summary for your AI, and "e1RM" is your estimated best. FITLOG, RPE and RIR stay as they are.
- **Planks, wall sits and hangs are in seconds:** The box says Seconds, and 45 is saved as 45 sec. Exercises planned in reps are not touched.
- **Still going?** If a workout has been open for five hours with no changes, Today says when it started and asks you to finish or discard it.
- **Larger text fits:** The save warning moves down when the workout header grows, long exercise names stay whole, and nothing shows through the rest timer.
- **Includes v186:** One look across the app and a fresher workout editor.

## v186 — release

- **One look everywhere:** Cards, buttons, boxes and small labels now match on Today, History, Coach, Progress, Settings and in a workout.
- **A fresher workout editor:** Everything is where it was. Sets are easier to read, checks are round, and the set you are on is highlighted.
- **Coach cues you can read:** Each cue shows two lines. More appears only when there is more to read.
- **Full workout names:** Long names no longer get cut off on the running workout card, and the editor header shows two lines.
- **Finish is a full-width button:** Discard sits quietly under it.
- **Your week stays on screen:** The row of days on Today is there during a workout too.
- **Bigger labels:** The bar at the bottom uses larger text.

## v185 — release

- **A calmer Today:** Your week is one row of days at the top. Today's plan is one card with its exercises as pictures and one Start button.
- **One button for everything else:** Log something else opens a blank workout, a pasted plan, or any activity. The ones you chose come first.
- **History by week:** Each week has its own group with a workout count. Rows show the day, the name, records and one short line. Share is still right above the arrow.
- **Find workouts faster:** Filter by Lifting, Cardio or Skipped. Search opens from the magnifier. Edit and Repeat are at the top of an open workout, and Next 50 is under the list.
- **Coach in two steps:** Copy your summary, then paste the answer. Pick the next workout, a whole week or templates first. What is included is one tap away.
- **Simpler words:** Plans now say how many exercises they have, not blocks.

## v184 — release

- **A simpler first screen:** New people see one question, "What are you doing today?", with three choices: Lifting, Run, bike or sport, and I have a plan.
- **Three ready-made first workouts:** Full body, No equipment and Dumbbells only. Each has three exercises, and you type your own weights.
- **Add exercise knows you better:** It starts with what you usually do next, based on your own finished workouts. Each exercise shows what you did last time.
- **Exercises you have done come first:** Pick Chest, Back or any group and yours are at the top. Longer names no longer get cut off.
- **Add activity is all pictures:** The ones you do most are at the top. Search and your own activities are one tap away.
- **Shortcuts for Today:** Choose them from the same pictures, under All sports.
- **Logging a run or sport is shorter:** Big boxes for distance and time, pace worked out for you, and Easy, Medium or Hard. The exact 1 to 10 number and notes are still there.
- **HYROX is easy to find:** It is also in the activity list, even when its card is hidden on Today.

## v183 — release

- **Settings is a short list now:** Eight plain rows, each with its own page: Goals and events, About you, Workout defaults, Exercises and tests, Colors and pictures, What shows on screen, Backup and restore, and About and updates. Nothing was removed.
- **Your backup comes first:** The top card says when you last saved a backup and how many workouts came after it, with one Save button.
- **See values without opening:** The list shows your units and rest time, color, number of goals, and exercises still to review.
- **Easy to go back:** Tap Settings at the top, tap the Settings tab, or swipe back. You return to the same place in the list.
- **One place for what you see:** What shows on screen has switches for Today and Progress. Hiding something never deletes it, and what you already hid stays hidden.
- **Technical details moved out of the way:** Storage, offline files, updates and the sample log are under About and updates.
- **HYROX starts hidden for new people:** The card appears on Today after your first HYROX, or when you turn it on. If you chose to show or hide it, that stays.

## v182 — release

- **A real bodyweight chart:** Progress, Body now shows a full-width line with dates and a scale. Faint dots are your weigh-ins and the line is your trend. Pick 30 days, 90 days or All, and tap or drag to read any day.
- **The change in plain words:** One line says how your trend moved and over how many days, for example "Trend down 1.2 lb in 28 days".
- **A fairer trend:** It now follows calendar days instead of counting weigh-ins, so weighing in weekly works as well as daily. Your trend number may shift a little; your saved weigh-ins do not change.
- **Honest days on Today and Overview:** They show the real number of days between weigh-ins instead of always saying 7.

## v181 — release

- **Recent shows each exercise once:** Two spellings of one lift no longer appear as two rows in Add exercise, and ticking a Recent exercise that is not in the library now adds it.
- **Muscle map corrected:** Reverse Pec Deck counts for rear delts instead of chest, and wrist curls no longer count for biceps. Power Clean, Clean and Jerk, Snatch and hip abduction now count, so past weeks may change a little. Your own muscle choices still win.
- **Seconds stay seconds:** Logging 25 against a "30 sec each side" target is kept as 25 seconds per side, not 25 reps.
- **Copying a workout is more honest:** If an effort or a tiny load cannot be copied, the message names the set, and it still says when your own notes stay in the app.
- **Safer erase:** Erasing a nearly empty log no longer replaces the recovery copy that holds your real history.
- **Clearer when a save fails:** The app says that your last action was not saved, and what happened to the edits after it.
- **Backups on iPhone:** If the share sheet cannot open, the app no longer says your backup was saved.
- **Long logs stay fast:** Records are found in one pass, and a restore lists its changes 50 at a time.
- **Your streak goal sticks:** Going back to 5 days is no longer undone by restoring an older backup.
- **Lighter drawings for everyone:** Phones that still kept the older, heavier exercise pictures now get the new ones.

## v180 — release

- **A calmer Progress:** It opens on a short overview: this week in one line, a bar for each of the last 8 weeks, and your last 7 days. Everything else is one tap away.
- **A page each for Lifts, Cardio and Body:** Lifts has your chart, best lifts, muscles and tests. Cardio is new and shows any activity week by week. Body has bodyweight and waist.
- **Your month on one page:** The days you trained, what you lifted and ran, and your latest best. Look back at earlier months, or share it as a picture made on your phone.
- **Calendar and choices moved to the top:** The two round buttons next to the title open the calendar and Modify Progress.
- **Sections you hid stay hidden,** on every page.
- **Easier chart:** Tap Change to pick another lift. The big number is your estimated best, with how much it moved in the period you picked.
- **Muscles in plain words:** The three muscles with the fewest sets are named under the map, and bodyweight shows its trend once instead of twice.

## v179 — release

- **A new screen for interval runs:** Tap Start run and the whole run shows as one bar: tall orange is hard, short blue is easy, and the current part is outlined. The distance or the time left is big enough to read while moving.
- **It moves on by itself:** Timed parts count down and the next one begins. A distance waits for you to tap Done, and the app measures how long it took.
- **Back, pause, and close:** Tapped too early? Back opens the last part again and its time carries on. Closing the screen or restarting the app keeps the run's clock.
- **Compare your rounds:** After the last part you see each round's time, the average and the pace. Nothing is saved until you tap Save run.
- **No runaway clocks:** A run left alone for a long time is paused instead of being counted for hours.
- **Build a run in five rows:** Warm-up, hard, easy, rounds and cool-down, each with plus and minus.
- **Calmer interval list:** The current part is no longer listed twice, and the list uses the same colors as the bar. Every editing tool is still under Edit intervals.
- **Times you can read:** A measured run shows 19:37 instead of 19.62 min.

## v178 — release

- **Six new drawings:** Power Clean, Sit-Up, Dead Hang, Wall Sit, Bird Dog and Inverted Row, in the same style as the rest.
- **More lifts count in the muscle map:** Incline Dumbbell Press, Cable Fly, shrugs, front raises, Arnold press and others were missing, so past weeks may now show more sets. Your own muscle choices still win.
- **Tidier Add exercise:** Picking an exercise replaces the empty starter card instead of leaving it behind, and a HYROX no longer fills Recent with Run 1, Run 2, Run 3.
- **Plans keep your marks:** Sets you mark "to failure" stay marked when you save or start a template. Sending a started workout back to your plan removes marks you added that day.
- **Your split carries on:** Deleting the template you did last no longer restarts the split from the first day.
- **HYROX times in hours:** An hour or more shows as 1:15:30, and you can type it that way when correcting a split. Text no longer shows through the timer header.
- **Bodyweight follows your color:** The weekly change on Today uses your theme color, up or down. It was always green for losing weight.
- **Best lifts fits the screen:** Cards no longer run past the edge, and you can show every exercise in the comparison instead of the first 12.
- **Clearer Progress:** A week with one missing distance still shows the distance you logged. Fold-outs have arrows, and dates read the same everywhere.
- **Progress stays still:** The page no longer jumps when the muscle map appears, so quick taps land where you aim.
- **Damaged backups explained:** A backup with a broken waist list is refused in plain words.
- **Less in the way:** The saved summary is no longer covered by a pop-up saying the same thing.

## v177 — release

- **Honest run summary:** Finishing with intervals left now says the run was started, as History does. Before, the summary called it done.
- **One Undo in HYROX:** The timer screen no longer shows two Undo buttons for the same thing.
- **Less repetition on Today:** What you logged today is listed once, unless another workout is still planned.

## v176 — release

- **iPhone backups really save:** In the Home Screen app, **Save full backup** opens the iPhone save sheet. Before, it opened a preview page and counted as a backup even if nothing was saved.
- **Backup reminders stay honest:** Closing the save sheet no longer counts as a backup. CSV files, recovery copies, history text and share images use the same sheet.
- **Shorter AI brief:** The instructions are about 3,000 characters shorter in a new chat. Your dates, goals, training, options and every workout format are still there.
- **Lighter pictures:** All 120 exercise pictures look the same but take about 40% less space. Five faint ones are now easier to see.
- **More pictures found:** 45-degree back extensions, Farmer's Walk and Ball Slams now show a picture. Their history stays under their own names.
- **Small fixes:** **More** appears on a coach cue only when text is hidden, activity names are bold, and unused code and styles are gone.

## v175 — release

- **Runs are simpler to follow:** You see the current interval, what comes next and one line for each interval. Tap any line to log something different.
- **Edit intervals:** Changing rounds, order, times and distances is one tap away, with every tool that was there before.
- **Know the run before you open it:** The closed card shows the plan, such as 10 min easy, then 5 × 400 m.
- **Share in one tap:** Strength workouts in History have a share button above the arrow, and the summary after a workout offers it too.
- **Friendlier first use:** The welcome is shorter, and a three-step card takes a new person straight to a first workout. AI setup waits until later.

## v174 — included in v175

v174 was stopped before publishing: testing on a simulated iPhone showed its bottom bar fix cut off the labels. v175 has the corrected fix and everything below.

- **Bottom bar in the right place:** Opening the app from the iPhone Home Screen no longer leaves the tab bar floating too high.
- **Mobility you can read:** Full move names and doses show in the preview, the workout and History. **Edit moves** opens the fields.
- **No more stray arrows:** Rows with their own plus sign or arrow no longer show a second ▶ on some iPhones.
- **Header stays readable:** The workout header and rest timer stay below the clock while the keyboard is open.
- **Drop sets keep moving:** Finishing the set before a drop set stops a rest that is still counting down.
- **Clearer set counts:** History says `14 completed sets + 4 warm-ups` instead of adding them together.
- **Tidier windows:** Save and Share fit on the share card, and the import window has no empty strip.

## v173 — release

- **AI can plan drop sets and sets to failure:** Your coach's workout can now mark a set `DROP`, `FAILURE` or both. You see it in the preview and while training, and the rest timer does not start before a drop set.
- **Full exercise names:** The name has its own line on the workout card, with the buttons underneath.
- **Deleted workouts stay deleted:** The app now remembers up to 10,000 deletions instead of 500, so merging an old backup does not bring them back.
- **Safer merges:** Streak goals, finished workouts, waist entries and exercise links are no longer lost or undone when two copies are merged.
- **Honest copies:** Copy as FITLOG no longer fills gaps in a finished workout with planned numbers, and keeps `/side`.
- **Fairer weekly numbers:** Progress compares this week with the same days last week.

## v172 — release

- **Your own streak goal:** Tap the streak at the top of Today and choose 1 to 7 days a week. Earlier weeks keep the goal they had.
- **Share card preview fixed:** The card now appears as soon as it opens, and it uses your accent colour.
- **Colours follow your theme:** The next planned date uses your accent, and calendar dots and chart lines no longer share a colour in some themes.
- **Clearer workout cards:** The exercise drawing no longer covers your last result, and long names end neatly.
- **Drop sets and failure in FITLOG:** Copy as FITLOG now includes them as a note.

## v171 — release

- Added a share card for completed strength workouts: Story, Square and transparent Overlay images, drawn on the device and offline.
- Added a training context log on Today for field work, unit PT, poor sleep, travel, heavy work and adverse conditions. It is included in the Coach Brief and never counts as training.

## v170 — release

- **One exercise, many spellings:** Settings > Exercise names finds likely duplicates and lets you count them as one. History, PRs, trends and artwork follow. Saved workouts are not changed, and you can unlink at any time.
- **Forgiving search:** `pullup`, `farmers carry` and `dead lift` now find their exercises in the picker and History.
- **Last 3 sessions in the workout:** Earlier results open inside the exercise with RPE and RIR, and a load change only when reps match.
- **Storage and accessibility:** Free up space button, exercise list available offline from first launch, larger buttons, better focus and Undo for removed goals.

## v169 — release

- **Shorter Today screen:** Two or more planned workouts share one card. Tap a row for Preview, Skip and Delete. Skip can be undone.
- **Rest timer on return:** A rest that ended while the phone was locked shows how long ago it finished, and leaving the workout no longer loses it.
- **Safer taps:** Double-tapping the last HYROX segment no longer saves the session, and changing an activity's type can be undone.
- **Artwork for every activity:** Five new drawings, a picture for activities with their own names, and more exercise spellings recognised.

## v168 — release

- **Both sides count:** `12/side` is 24 reps in lifting volume, and per-side or timed sets now count toward muscle coverage and training days. Per-hand dumbbell loads were already doubled and are not doubled again. **Past volume totals go up** if you logged per-side sets.
- **One set of PR rules:** History, the workout and the finish card always agree. A Rep PR now means more reps than ever at that weight or heavier, and a first session is a baseline, not a PR.
- **Exports that match your log:** Coach Brief shows `Bodyweight + 25 lb`, RIR and notes on unfinished work. CSV lists every set of a skipped workout.
- **Restore on a new phone:** Choosing **Start blank** or the starter setup no longer beats the goals, profile and settings in your backup.

## v167 — release

- **Numbers keep their meaning:** `92,5` is read as 92.5, and pasted text in another unit (`100 kg` in a lb box) or an ambiguous `1,000` is refused with a message instead of saved wrong.
- **Honest FITLOG copy:** `12/side`, `8 each leg`, `30 sec` and similar reps now copy and import. Only finished work is copied, and anything left out is named.
- **Safer saving and recovery:** Retry repeats the action that failed, the save warning no longer covers Back, a log that cannot be opened can be restored from that screen, and erasing twice keeps your good recovery copy.
- **Merge and custom-exercise fixes:** Deleted weigh-ins cannot displace valid ones, far-future timestamps lose to real edits, **Create as Custom** works from search, and names such as `constructor` no longer crash the app.

## v166 — release

- **Light / Dark Exercise Icon Style:** Defaulted exercise SVGs to crisp black lines on a soft light tile (`#f2f3ee`), with a `Settings → Appearance & quick log → Exercise icons` toggle (`Light` / `Dark`) persisted in IndexedDB and JSON backups.
- **48px Exercise Card Thumbnail Placement:** Removed the `32 × 32 px` icon beside the exercise name so long names never clip, and moved a clickable `48 × 48 px` thumbnail to the right of the sets-progress / `Last 2 sessions ▸` row (Activity cards keep their inline icon).
- **Compact Set Badges & `Set type` Chip Row:** Removed the `…` icon inside `.set-number` boxes, displayed `W1` / `F1` / `D2` / `DF3` without `@target` clutter (keeping `@`/`R` only on normal working sets), and replaced 3 separate menu rows with one `Set type` chip bar (`Norm` · `W` · `F` · `D`).
- **No Auto-Open Keyboard in Picker & 1-Tap Import Paste:** Prevented initial dialog autofocus on `Add exercise` / `Add activity` and `Import workout` so the iOS keyboard stays closed until you tap a text field, and added a compact **Paste** button in `Import workout` to read from the clipboard in one tap.

## v165 — release

- **115-Exercise SVG Pack & Runtime Cache:** Extracted 115 unique faceless line-art SVGs and `exercises.json` into `public/assets/exercises/` with CC BY-SA 4.0 attribution (`docs/EXERCISE-ART-LICENSE.txt`), `64 × 64 px` dark-mode-inverted thumbnails (`filter: invert(1)`), initials-badge `onError` fallbacks, and a versioned Cache-First `sw.js` runtime cache (`exercise-art-v2`) with zero install precache bloat.
- **Slidable Mobile Picker & Backup-Safe Custom Exercises:** Redesigned `Add exercise` / `Add activity` into a mobile bottom-sheet picker with sticky `16px` alias search, horizontally slidable category pills (`Recent` · `All` · `Chest` · `Back` · `Shoulders` · `Arms` · `Legs` · `Core` · `FORCE & Power` · `Activity` · `+ Custom`), 1-tap add, multi-select (`Add N items`), inline `+ Custom` creation persisted in `TrainingState.customExercises` (surviving JSON backups), and clickable `32 × 32 px` live card thumbnails with a `200 × 200 px` preview dialog.
- **Failure (`F`) & Drop (`D`) Sets:** Added `Mark as failure set` and `Mark as drop set` actions in the set `⋯` menu, `F` / `D` badges in the live editor and History, `completedAsPlanned: false` deviation tracking, and `(to failure)` / `(drop set)` context in Coach briefs.

## v164 — release

- **Wave 1 (Storage, Merge & Undo Safety):** Added per-session transactional IndexedDB `state-revision` guard; clamped far-future timestamps in LWW merge/`portableBackup`; preserved `pendingConflicts` when `canonical === displayed`; compacted conflict caps; stripped tombstone-overlapping IDs on local load; guarded Undo closures with `logEpochRef`; blocked rest-only/all-skipped activity auto-completion; converted remaining interval/round Undos to ID/delta-safe; preserved metadata edits on empty-work History exit.
- **Wave 2 (Coach Exports, FITLOG v3 & Weekly Cards):** Gated all-off Coach briefs (`SAVED PLANS`, templates, `TODAY`), broadened edited-profile multi-day rewrites, validated `1–10` energy, preserved `INTERVALS|` on segmented/efforts FITLOG exports, aligned `canSerializeFitlogV3` with parser caps, surfaced root-cause recovery errors, and showed `—` / accurate bodyweight-only labels in weekly cards.
- **Wave 3 (Code-Split, Scale, Option B Progress Tab & iOS Polish):** Decoupled `workout-editor` & `hyrox-ui` from cold-boot `modulepreload`, trimmed `splash/`/`screenshot-*` from atomic precache, eliminated duplicate cold-load Zod parse, narrowed `buildExerciseTrends` deps, remembered the last-selected Progress sub-tab (`Option B`), added `visualViewport` `--kb-inset` dialog clearance, raised mobile `Input` to `44px`, and updated `public/screenshot-narrow.png` & Today update-badge `aria-label`.

## v163 — release

- **Wave 1 (Data Integrity & Persistence):** Added tombstones for bodyweight, segments, efforts, and mobility moves (`recoverDeleted` re-IDing); added `storageEpoch` guard across `resetTrainingData`; swept browser session/local storage on reset/replace; guarded Waist Undo and dual-active `deleteWorkout` Undo; transitioned editor lease to `"checking"` on `pagehide`/`onResume`; added `roundConvertedWeight`, ID-based `Duplicate interval` Undo, and regenerated mobility/segment group IDs on workout copy.
- **Wave 2 (Analytics, HYROX, FITLOG & Coach):** Unified weekly summary (`today` cap, `hasTrainingEvidence`, HYROX `runKm` exclusion), guarded warm-up-only circuits and skipped unmapped coverage, fixed `SessionReceiptCard` partial cardio & bodyweight-only display, excluded unfinished `segmentElapsedMs` on `endedEarly`, capped Epley e1RM to `1–10` reps, added added-weight bodyweight PRs, tightened FITLOG v3 scanner/serializer (`REPEAT<=50`, `RUCKLOAD`, 100-set cap) and CSV export (`w.notes`, `speed_kmh`), and fixed Coach brief/draft edge cases.
- **Wave 3 (Perf, Bundle Split, iOS Ergonomics & A11y):** Added `allWorkoutPersonalRecordIds(state)` for History, lazy-loaded `HyroxSetup`/`HyroxResults`, memoized `strengthProfile`, removed unused `next-themes` & `@musclemap/core`, enforced `16px`/`44px` touch ergonomics across Mobility/notes/Import/Progress/Today, fixed heading hierarchy and Progress tablist keyboard navigation, and condensed `README.md` `## Updates`.

## v162 — release

- **iPhone 17 Walkthrough Polish**:
  - Centered top toast pill (`left: 50%; transform: translateX(-50%)`) under the Dynamic Island (`app/globals.css`).
  - Fixed `Strength coverage` accent color (`var(--lime)` instead of `#b7d987`), collapsed `View all muscle totals` + `How exercises are matched` into one `All muscles & how sets count` drawer, and omitted empty `"Where ... credit came from"` rows (`app/views/progress-view.tsx`, `app/globals.css`).
  - Compacted `SavedPlanPreview` footer (`Start workout` + side-by-side `Copy`, `Template`, `Delete`), shortened Today's scheduled button to `Start workout`, omitted year on near-term event targets (`Jan 18 target`), and added dismiss `×` to `Last imported plan` (`app/views/today-view.tsx`, `app/views/reliability-bar.tsx`, `app/shell/app-screens.tsx`).
  - Widened Mobility drill names + stopped iOS Contact AutoFill, abbreviated `efforts` → `eff` + exercise card badges (`0/3 sets · 0/1 WU`), and put `Effort · optional` + `Add your note` side-by-side (`app/views/workout-editor.tsx`).

## v161 — release

- **Today Snapshot (Option C + P3)**: Added compact Bodyweight + Upcoming Event glance tiles and a `Recent session` card on Today, unified `This week` copy with the `{daysThisWeek}/{targetDays} goal` badge, and collapsed the empty Templates box into a quiet `+ Import template` link (`app/views/today-view.tsx`).
- **Top Compact Single-Pill Toasts & Undo Cleanup (D4)**: Switched `<Toaster>` to `position="top-center"`, `visibleToasts={1}`, `duration={3500}`, and added `toast.dismiss(toastId)` across all remaining Undo actions (`components/ui/sonner.tsx`, `app/globals.css`, `app/views/workout-editor.tsx`, `app/views/settings-view.tsx`, `app/views/today-view.tsx`).
- **Mid-Workout Offline Indicator (D1)**: Added inline `Offline · saved locally` status inside `.workout-header` (`WorkoutEditor`, `QuickActivityReview`, `HyroxWorkout`).
- **QuickActivityReview & WorkoutEditor Polish (D2, D3, P1, P2, P4)**: Deduplicated `QuickActivityReview` card header with a 2-column Duration/Distance grid; made mobile Back icon-only and abbreviated header progress (`sets`, `WU`, `act`, `skip`); collapsed exercise `Last … sessions` into an inline `Last: … ▸` pill; added a `Back to simple` toggle on unlogged Circuit station steppers.

## v160 — release

- **Coach Energy Slider Mobile Width**: Adjusted quick-energy row spacing (`gap-1.5`, `px-2.5`, `min-w-[44px]`, `overflow-hidden`) so `Unspecified` never overlaps the `7d | 14d` toggle on `402px` mobile viewports (`app/views/coach-view.tsx`).

## v159 — release

- **Regression Fixes & Repository Cleanup**:
  - **Header & Dialog Toast Layering**: Adjusted `Review` header CTA padding for wider title clearance on Linux/iOS WebKit; raised bottom `<Toaster>` to `z-index: 100` and dropped to `bottom: 12px` while modals are open so dialog toasts are visible without covering dialog buttons (`app/views/workout-editor.tsx`, `app/globals.css`).
  - **Quick-Log & Quick-Pick Fixes**: Passed `quickLogActivityId` synchronously inside `startWorkout` to prevent full-editor mount flash (`app/shell/use-workout-controller.ts`); added `catch` error UI, `<div>` landmark, and abbreviated mobile `Back` in `QuickActivityReview` (`app/views/quick-activity-review.tsx`); excluded `"New exercise"` from quick-pick chips, restricted chips to blank/new exercises, and added `onPointerDown` + `onNameBlur` (`app/views/workout-editor.tsx`).
  - **Circuit, Coach Slider, Benchmarks & Comparisons**: Applied `"Station"` fallback labels across all `GroupedActivityStepper` circuit rows and hid `.routine-rounds-bar` on `hasIntervalsVisible`; guarded `CoachView` energy slider against free-text values (`NaN`/`"7/10/10"`) with `44px` touch targets and `aria-valuetext` (`app/views/coach-view.tsx`); narrowed `cloud-sync.ts` legacy benchmark tombstone checks (`app/persistence/cloud-sync.ts`, `app/views/benchmark-settings.tsx`); merged duplicate exercise blocks per workout in `exerciseComparisons` (`app/domain/exercise-comparison.ts`).
  - **Cleanup**: Removed dead `--header-toast-top`/`--reliability-bar-height` ResizeObservers, updated `UPDATE-INSTRUCTIONS.txt` and `README.md` captions, and removed stale local branches.

## v158 — release

- **Hardening, Live Bug Fixes & Mobile UX**:
  - **QuickActivityReview Header Clearance**: Removed conflicting `.page-stack` padding from `.workout-main` and wired `ResizeObserver` `--measured-header-height` on `.workout-shell` so `Log Run` / `Log Soccer` always renders cleanly below the fixed header (`app/views/quick-activity-review.tsx`, `app/globals.css`).
  - **Workout Editor & Circuit Fixes**: Renamed `"Review workout"` header CTA to `"Review"`; fixed stale `workout`/`exercise`/`efforts` closures; added mixed-unit inline tags (`lb`/`kg`) when remaining sets convert units; fixed warm-up-aware insert-set toast numbering; removed duplicate Circuit rounds bars, `"Add station added"` toast, and `"Interval"` fallback labels; added 1-tap exercise quick-pick suggestions on new exercises; wrapped superset plate loading copy (`app/views/workout-editor.tsx`).
  - **Coach, HYROX, Progress, History & Toasts**: Replaced Coach 2-row 1–10 energy grid with a compact single-row slider (`1–10` + `Unspecified`/clear pill); added 1-tap `Undo` and debounce feedback to `.hyrox-controls`; fixed `calendarRequest` on the Calendar subtab and added `+ Plan workout` on future dates; preserved `sessionStorage` across History Demo exit; moved `<Toaster position="bottom-center" />` above `.mobile-nav`; fixed `402px` body width and `>= 44px` coarse-pointer touch targets.
  - **Domain, Interchange & Persistence**: Fixed `"As prescribed"` false positives on unfinished planned sessions, `includeFitlogRules` persistence in `loadCoachDraft`, `workoutToFitlogV3` modified `REPEAT` serialization, `bodyweight:added` scoring/trends in `exerciseComparisons`, `migrateAcceptedEvidence` optional legacy arrays, legacy benchmark tombstone resurrection on merge, `portableBackup` double `decodeURIComponent`, and pre-read `MAX_BACKUP_BYTES` check.

## v157 — release

- **Quick-Activity Review & Today/Coach/Progress Fixes**:
  - **QuickActivityReview Header & Validation**: Wrapped content in `.workout-main` and wired `demoMode` (`.in-demo`) so fixed headers no longer overlap the title; added `1–10` Effort validation, empty-save blocking with inline `role="alert"`, and direct `onFinish` saving without a premature `onUpdate` (`app/views/quick-activity-review.tsx`, `app/shell/workout-screen.tsx`).
  - **Today Weekly Summary Card**: Moved below Quick log and above Templates, removed `Last: <activity name>`, and upgraded to a full-width `This week (Mon–Sun)` card with 7 `M T W T F S S` day pills (`app/views/today-view.tsx`).
  - **FITLOG Format Rules Toggle**: Exposed `"Include FITLOG format rules"` inside `Included in brief` across all brief modes (`new`, `continue`, `templates`) in `CoachView` and `CoachDialog` (`app/views/coach-view.tsx`, `app/views/today-view.tsx`, `app/interchange/coach-export.ts`).
  - **Per-Exercise Comparison (`Previous` vs `Latest`)**: Separated `Previous` (`sessions[sessions.length - 2]`) from `Latest` (`sessions[sessions.length - 1]`) and `Best` in `exerciseComparisons` and `StrengthProfileCard` (`app/domain/exercise-comparison.ts`, `app/views/progress-view.tsx`).

## v156 — release

- **Phase 3 & Today Polish**:
  - **Dedicated Quick-Activity Review**: Tapping a simple quick-log activity (Run, Soccer, Bike, Yoga, Swim, etc.) opens a focused `QuickActivityReview` screen with 1 final `Save <activity>` button plus an `"Open full editor"` escape hatch (`app/views/quick-activity-review.tsx`, `app/shell/workout-screen.tsx`).
  - **Weekly Progress Opening View**: Added `weeklyProgressSummary` (`app/domain/weekly-summary.ts`) and `WeeklyComparisonCard` at the top of Progress comparing current Mon–Sun vs. prior week (days trained, sessions, run distance, strength sets, soccer minutes).
  - **Per-Exercise Comparison**: Added `exerciseComparisons` (`app/domain/exercise-comparison.ts`) and collapsible `Exercise comparison` inside `StrengthProfileCard`, keeping Barbell (`Total load`), Dumbbell (`Per hand`), and Bodyweight strictly separate with Previous / Best / 42d Trend.
  - **Neutral Plan Compliance Summaries**: Added `workoutComplianceSummary` (`app/domain/compliance-summary.ts`) and calm compliance/two-a-day badges (`As prescribed`, `12/13 sets · 1 skipped`, `1st session` / `2nd session`) on History cards.
  - **Compact Follow-Up Coach Brief**: Added `"Include FITLOG format rules"` toggle in `CoachView` and `CoachDialog` for `Continue` chats to shrink repeated prompts.
  - **Real Code-Split Verification**: Added built-bundle assertions in `scripts/check-pwa.mjs` verifying `workout-editor` and `hyrox-ui` stay out of the cold-boot entry chunk.
  - **Today Weekly Dots**: Added a clean Mon–Sun 7-dot row inside Today's `This week (Mon–Sun)` summary bar.

## v155 — release

- **Today & Progress Polish**: Removed the visible `Streak rule:` text below Today's weekly summary, restored horizontal swipe scrolling on mobile `.quick-grid` quick-log pills, and simplified `Last 7 days` headings on Progress by dropping `(rolling)`.

## v154 — release

- **Phase 1 — Correctness & Data-Trust Hardening (Steps 1–19)**:
  - **Progress & Weekly**: Progress `Calendar` subtab renders the calendar grid directly on fresh logs; `ActivityBreakdown` distinguishes 3 Weekly empty states (no cards selected, no training, or unmatched training naming what was logged) and avoids `"0 km"` on no-distance runs.
  - **Coach Brief & Draft Integrity**: Wired `CoachDialog` `Included in brief` toggles; gated future-dated `SAVED PLANS` on `sections.futureSchedule`; implemented 3-state (`undefined`/legacy `""` inherit, `null` Unspecified/cleared, explicit value) resolution across energy, sleep, soreness, restrictions, and schedule with resolve-time midnight expiry; cleared `coach-loop-coach-draft` and `coach-loop-position-*` on reset and replace restore; wired quick `Copy brief` to stamp `lastCoachBriefAt` and advance active `since`/`sinceAt`; removed single-session default profile contradictions in multi-day/template prompts; removed dead `buildQuickCoachBrief`.
  - **Receipts, Today, Backups, Restore-Merge & FITLOG v3**: `SessionReceiptCard` shows completed cardio when strength is skipped and surfaces cardio in mixed sessions; deterministic `sortCompletedWorkoutsNewestFirst` / `latestCompletedWorkout` across Today surfaces; `isoToLocalDay` local calendar day comparison in 14-day backup reminder; item-level `updatedAt` merge by `id` for nested cardio `segments`, `efforts`, and `mobilityMoves`; completed/total warm-up counts in header and finish review; `workoutToFitlogV3` prefers actuals on completed workouts and stops fabricating `"1"` reps or unrecorded load; added live `offline`/`online` listeners + compact `OfflineStatusPill`.
- **Phase 2 — Daily Usability, Gym Ergonomics & Layout (Steps 20–29)**:
  - **Supersets & Rest Timer**: Superset-aware auto-rest deferral (`shouldAutoStartRestForSet` waits for the final partner in the round) + manual `Start rest` fallback + next-set weight/reps preview in `RestTimer`; compact active superset round layout with expandable full set list.
  - **Workout Editor & Quick Log**: `+ Add exercise` uses blank `plannedReps: ""` mid imported/planned workouts; `All sports` quick-log shortcut lists all 15 activity types with direct launch and pin/unpin (fixing mobile strip overflow); adding an activity to an empty blank workout drops the untouched `"New exercise"` placeholder; added `"Show HYROX simulation on Today"` toggle and clarified `"Show HYROX in Weekly"`.
  - **Touch Targets, Landscape, Time Windows & Settings**: Expanded remaining `>= 44×44px` hit areas, added 44px muscle chips below `BodyCoverageMap`, added `@media (max-height: 460px) and (orientation: landscape)` compaction, expanded stacked Sonner toasts with `>= 44px` Undo button and `"Kept the newer bodyweight entry"` feedback, disambiguated `This week (Mon–Sun)` vs `Last 7 days (rolling)` with visible streak rule, unified `Run` naming, elevated Today scheduled-start hierarchy & two-a-day focus, added `Training constraints` Settings section backed by `coachCheckIn`, and trimmed `FirstSteps` welcome to ~45 words with 3 actions (`Start blank`, `Explore sample log`, `Restore backup`).
- **Docs & Tests**: Added `tests/v154-step*.test.ts` regression suites and `docs/releases/V154-UPDATE-NOTES.md`.

## v153 — release

- **`[V153-1]` Code-Splitting (`21aa5e8`)**: Extracted `CoachCue` and `WorkoutVolume` into `app/views/workout-badges.tsx` so `TodayView` and `HistoryView` no longer pull `workout-editor.tsx` into the cold-boot bundle, and lazy-loaded `WorkoutEditor` (`152 KB`) and `HyroxWorkout` (`103 KB`) via `React.lazy` + `<Suspense>` in `app/shell/workout-screen.tsx` + `vite.config.ts` manual chunks — cutting initial `index` JS from `483 KB` to `302 KB` (`80.73 kB` gzip) and `vendor-ui` from `134 KB` to `62 KB`.
- **`[V153-2]` iOS Splash Screens (`7904ff7`, `E-F10`)**: Added `scripts/generate-splash.mjs` and 7 deterministic dark-mode (`#10120f`) PNG `apple-touch-startup-image` screens in `public/splash/` linked from `index.html` (covering iPhone 17/16 Pro portrait & landscape, Pro Max, standard, Plus, 13/14, and SE).
- **`[V153-3]` Legacy Shim Cleanup (`dab3a6e`)**: Migrated remaining legacy test imports in `tests/training-regressions.test.ts`, `tests/training-workflow.test.ts`, and `tests/hyrox.test.ts` to canonical paths and removed all 11 one-line root `app/` re-export shims.
- **Tests & Docs**: Added `tests/v153-arch-and-pwa.test.ts` and `docs/releases/V153-UPDATE-NOTES.md`.

## v152 — release

- **`[V152-1]` Today State-Machine Hierarchy (`05893e8`)**: Added live progress bar + count (`done/total done`) to the Active Workout card, promoted Today's scheduled workout into a dedicated hero card above Split Rotation, added a compact `"Logged today"` completion strip with `View` for post-workout two-a-day clarity, and elevated Split Rotation when Today is open.
- **`[V152-2]` Workout Editor Breathable Set-Card Grid (`e00c828`)**: Upgraded `.set-row.compact-set-row` into distinct rounded cards with warm-up amber tints, active-next accent borders, unit-aware `Weight (lb/kg)` column headings, and higher-contrast input pills while preserving `W1` and RPE/RIR placement inside `.set-number`.
- **`[V152-3]` Session Receipt Hero & PR Spotlight (`bc1885d`)**: Redesigned `SessionReceiptCard` with a top-right radial glow, solid `✓ Session saved` badge, prominent hero stat (`Volume` / `Duration` / `Total`), and deduplicated `PR` spotlight chips (`Exercise · PR Kind`).
- **Tests & Docs**: Added `tests/v152-ux-redesign.test.ts` and `docs/releases/V152-UPDATE-NOTES.md`.

## v151 — release

- **Coach Preview Scroll Fix**: Locked Coach `Preview exact text`, manual-copy dialogs, and `.fitlog-example` `<pre>` blocks to vertical-only scrolling (`overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere] touch-pan-y`) so long unbroken FITLOG/prompt lines wrap cleanly without horizontal scrolling on iPhone.
- **M22 — Coach-Cue Export & FITLOG v3 Serializer**: Added `workoutToFitlogV3` and `canSerializeFitlogV3` in `app/interchange/fitlog.ts` (round-tripping strength, supersets, warm-ups, `bodyweight`/added/each/total loads, segmented `REPEAT` blocks, mobility `MOVE`, force `EFFORT`, and session/exercise/activity `coachNotes`); added opt-in `Coach cues` toggle (`coachCues: false` by default) in Coach brief `Included in brief`; added `coach_cues` column to CSV exports; added **Copy FITLOG** in Today's `SavedPlanPreview` and **Copy as FITLOG** in History's `⋯` menu.
- **Tests & Docs**: Added `tests/v151-m22-and-preview-scroll.test.ts`, Playwright `390×844` Coach preview vertical-scroll check in `e2e/v150-touch-and-landscape.spec.ts`, and `docs/releases/V151-UPDATE-NOTES.md`.

## v150 — release

- **Data Integrity & High-Severity Fixes**: Guarded `restoreDeletedBodyweight` against clobbering newer same-day readings (`FIX-01`); added per-activity `mergeCardio` with `updatedAt` timestamps so local cardio edits survive `mergeRestoredState` (`A-CAR-1`); removed the HYROX weekly card force-append when the toggle is off (`A-S-1`); updated `backup-reminder.ts` and Settings backup status copy to track edits to previously completed workouts (`UX-06`); added `resolveSessionReceipt` so History edits and deletions update or clear the Session Saved receipt (`FIX-05`).
- **Workout, Progress & Interchange**: Switched `sinceAt` brief filtering to strict `>` epoch comparison (`FIX-03`); propagated async IndexedDB `QuotaExceededError` in `writeSnapshotOnce` (`FIX-04`); made FITLOG v3 output rules and Coach profile phrasing count-aware in multi-block modes (`FIX-08`); fixed `hasVisibleSectionsForProgressTab` to scan all enabled Progress sections including Calendar (`FIX-09`); added `loadType: "weighted"` to Demo planned sets (`UX-04`); scoped blank-workout empty-rep requirements and en-dash rep-range explicit-reps rules (`UX-05`); added warm-up-only finish guidance and disambiguated `"Review workout"` / `"Mark activity complete"` labels.
- **Coach Tab Overhaul**: Wired Quick brief to saved constraints, equipment, and session time (`FIX-02`); replaced the assumed `8/10` energy default with `Unspecified` + a 2-row `1–10` 44px picker and local-day expiry (`UX-01`); persisted a shared Coach draft across tabs and modes with `"Clear draft"` (`UX-02`); added `"Included in brief"` section toggles (Waist OFF by default) and `"Preview exact text"` matching copied output (`UX-03`).
- **Today, Date Transitions & Mobile Ergonomics**: Gave today's scheduled workout the sole full-lime primary `Start` CTA over Split Rotation; replaced direct future `Start` with `"Preview"` (`Start today` / `Reschedule` / `Keep scheduled`) and added explicit overdue choices (`Log for [date]` / `Perform today`); fixed iOS weight/reps input scroll-jump (`reanchorFixedChrome` & `.set-input`); enforced `>=44×44px` touch targets and `874×402` landscape clearance.
- **Deferred**: `M22` (coach-cue export) remains intentionally deferred pending FITLOG v3 serializer design.
- **Tests & Docs**: Added `tests/v150-step*.test.ts`, `e2e/v150-input-scroll.spec.ts`, `e2e/v150-touch-and-landscape.spec.ts`, and `docs/releases/V150-UPDATE-NOTES.md`.

## v149 — release

- **Combined v148 Audit Fixes**: Fixed `SessionReceiptCard` working-set count (excluding warm-ups/skipped sets), added cardio-only (`Duration` / `Distance`) and HYROX (`Total` / `Segments`) tiles, used `workoutDisplayTitle`, and scrolled History to top on finish (`G-NEW-2`, `L-NEW-1`); switched `bodyweightTrendSeries` same-date tie-breaking to `timestampMs` epochs (`G-NEW-3`); added `public/404.html` GitHub Pages SPA redirect (`E-NEW-1`), `pageshow` share-param resumption (`E-NEW-3`), and `[FITLOG]` pre-check in `launchQueue` (`E-NEW-2`); shortened Coach quick-note placeholder for `402px` viewports (`BUG-05`); backfilled `CHANGELOG.md` & `docs/releases/V144-UPDATE-NOTES.md` (`BUG-03`).
- **Tests**: Added `tests/v149-combined-audit-fixes.test.ts` and `docs/releases/V149-UPDATE-NOTES.md`.

## v148 — release

- **Deep Bug Hunt**: Fixed HYROX live PB pacing delta, 250ms timer gating & opaque `.hyrox-controls` footer; fixed `RestTimer` progress reset on shorter timers; wired Settings `barWeightLb`/`barWeightKg` into `PlateKeypadSheet` and handled `< barWeight`; silently reacquired Web Lock in `useLocalEditorLease` on `pagehide` return; isolated `SessionReceiptCard` & bodyweight nudge from Demo/delete/reset; routed Coach quick note to `emphasis`; ignored `[FITLOG:2]`/`[FITLOG:3]` in trailing AI prose; fixed calendar-day `delta7d` and `WaistTracking` `cm`/`in` summary/delta; switched `IntervalCountdownButton` to wall-clock deadlines; memoized History PR badges.
- **Docs & Gallery**: Added `tests/v148-bugfixes.test.ts`, `docs/releases/V148-UPDATE-NOTES.md`, and mobile-friendly `v148` Peach-theme screenshots in `docs/screenshots/`.

## v147 — release

- **Mobile Polish**: Scoped `.coach-action-row > button` to fix Energy `7/8/9` & `7d/14d` pill overlap, upgraded Coach brief actions to a 3-tile icon strip, replaced the raw streak emoji with `<Flame />` shown only at `>=1` week + `"This week"` glance strip on Today, and fixed `PlateKeypadSheet` mobile horizontal scrolling.

## v146 — release

- **v145 Follow-up Polish**: Balanced Quick Log horizontal pills, moved streak pill into Today's header, switched mobile dialogs to floating 4-corner-rounded sheets, removed `−15s`/`+30s` from `RestTimer`, removed `GymFocusView`, added live per-side plate breakdown inside `PlateKeypadSheet`, auto-opened Calendar at top of Calendar sub-tab, and added 7-day EMA weight readout beside the Bodyweight sparkline.

## v145 — release

- **UX & UI Redesign**: Compacted Today action strip & Demo bar, added `2px` Workout Editor header/rest progress bars & `<Sun /> Awake` toggle, anchored mobile dialogs as sheets, added Progress sub-tabs (`All | Weekly | Strength | Body | Calendar`) + 7-day EMA Bodyweight sparkline, removed duplicate HYROX live actions, added History auto-titles/PR badges/direct Export, segmented pills in Settings, and modular wildcards (`PlateKeypadSheet`, `SessionReceiptCard`, quick Coach brief).

## v144 — release

- **Audit Hardening**: Fixed concurrent benchmark attempt merges, LWW `exerciseAliases`, `deletedAttemptIds` filtering, `recoverDeleted` attempt restoration, subpath IndexedDB scoping, `efforts` type-change sanitization, and explicit `weeklyCards` preservation. Added `tests/v144-audit-fixes.test.ts` and `docs/releases/V144-UPDATE-NOTES.md`.

## v143 — release

- **Workout Editor**: Buffered `EffortInput` for `Effort · optional` (RPE/RIR) so editing or clearing RPE/RIR on a completed set never marks the set incomplete during transient keystrokes (`"8."`, `"89"`, etc.); normalizes trailing dots and reverts invalid values on blur.
- **Tests & verification**: Added `tests/v143-rpe-edit.test.ts`, extended `e2e/v142-audit-fixes.spec.ts`, and added `docs/releases/V143-UPDATE-NOTES.md`.

## v142 — release

- **Persistence, Backups & PWA**: Fixed `writeSnapshotOnce` error propagation & quota pruning, `deletedAttemptIds` benchmark/cloud-sync filtering, `field-conflicts` undefined deletion, `portable-backup` URI decoding, `recoverDeleted` expansion, and PWA lease/chime/wake-lock/offline-status/manifest hardening.
- **Domain & FITLOG**: Fixed `parseExactReps` `8-8` rejection, multi-hop swap chains & `gym_busy` superset restoration, `originBlockIds` clearing, template start guards, `isWorkoutFullySkipped`, >26 supersets, `!set.skipped` coverage/volume filters, and FITLOG v3 `bw +`/tag/segment validations.
- **UI, Editor, Demo Isolation & Mobile CSS**: Isolated Demo Undo toasts, fixed Today bodyweight nudge, sticky Import/Export footers on `402×874`, Coach brief disclaimer, `useLocalDay()` date freshness, `DialogHeader`/`NativeSelect` layout, and `.demo-bar`/`.mobile-nav` CSS.
- **Tests & verification**: Added `tests/v142-exhaustive-fixes.test.ts`, `e2e/v142-audit-fixes.spec.ts`, and `docs/releases/V142-UPDATE-NOTES.md`.

## v141 — release

- **Pass 2 Code Audit & Live `402×874` PWA QA Fixes**:
  - Unstacked Finish → `"Save as template"` and Settings → `"Edit training goals"` (`P-5`) modals, adding an empty-goals state inside the goals manager.
  - Fixed `GroupedActivityStepper` `Move up`/`Move down` across mixed repeat-group + standalone segment blocks, added 100-segment cap + Undo on ungrouped `Duplicate`, and aligned `"Complete all remaining"` toast copy.
  - Reset `CoachDialog` draft on Demo mode / reset / restore (`coachCheckIn` change), updated `days`/`mode` on `initialPlanKind` change, and fixed the template-mode prompt wording.
  - Polished iPhone 17 UI: Calendar detail pink event labels + `minmax(0, 1fr)` wrapping, `SavedPlanPreview` title `pr-10` clearance, single-line Settings restore option, and unclipped Swap placeholder.
- **Tests & verification**: Added `tests/v141-pass2-fixes.test.ts`, extended `e2e/v140-offline-and-overflow.spec.ts`, and added `docs/releases/V141-UPDATE-NOTES.md`.

## v140 — release

- **Muse Exhaustive Audit, Paul Requests & PWA Polish**:
  - **Persistence & Schema Integrity**: Fixed `/CoachLoop/<subpath>` IndexedDB scope resolution (`G-BUG-01`); preserved & replayed `pendingUpdatesRef` on commit failure (`H-1`); cleared nudge `localStorage` keys in `resetAll` (`S-8`); surfaced `ZodError` field names in validation toasts (`C-m-22`); added `substitutedForId` & `originBlockIds` and stripped dead `portraitLock`/`installedHintDismissed` & `"records"` (`S-3`, `S-4`, `A-S-2`); added `normalizeLoadedState` non-destructive dedupe/repair pass (`H-M-4`).
  - **Domain, Swaps, Discard, Segments & FITLOG**: Updated `substituteExercise` and `collapseTemporaryGymSwaps` to match by `substitutedForId` (`B-F-1`); fixed `swappedOriginalExerciseMap` for `A->B->C->A` chains (`F-2`); allowed all-skipped workout completion with `"Finish as skipped"` (`F-F-2`); preserved `plan_change` swaps, pruned ad-hoc blocks, and reset `hyrox.modified` on planned discard (`F-F-1`, `F-3`, `F-7`); rejected `AMRAP`/`EMOM`/`for time` in `parsePlanTextToSegments` (`BUG-03`); gated `"Running only"`/`"Walking only"` & `Efforts:` in Coach Export (`BUG-02`, `H-M-1`); added `moveSegmentBlock` (`N-5`); removed dead `app/cloud-sync.ts`, `projectLocalOverrides`, and `.effort-wheel*` CSS.
  - **Paul's Requests (`P-4`, `P-5`, `P-6`) & UI/Editor Polish**: Added `"Save as template"` confirmation `AlertDialog`s (`P-4`); wired Today `"Edit goals"` directly to the Settings goals editor (`P-5`); rendered `scheduleContext` `events` markers and `phases` range shading in Training Calendar (`P-6`); added `committing` double-submit guards, `useDeferredValue` + 500KB Import guard, Undo on `"Clear rotation"`, Workout Editor grouped `Move up`/`Move down` + kind chips + `×N −` toast + 0s interval guard + `rpe-`/`rir-` focus + label-only unit fix for skipped sets + Escape/non-empty name revert + `finishingRef`, and updated `manifest.webmanifest` (`display_override`, `share_target`, `file_handlers`) & `globals.css`.
- **Tests & verification**: Added `tests/v140-muse-fixes.test.ts`, `e2e/v140-offline-and-overflow.spec.ts` (real offline SW reload/mutation & zero inner card overflow), and `docs/releases/V140-UPDATE-NOTES.md`.

## v139 — release

- **Pass 2 Exhaustive Code Audit & Live iPhone 17 Verification Fixes**:
  - Fixed Custom (`Other activity`) logging style chips getting stuck on `Efforts` (`activityLoggingStyle` + `CardioEditor` clearing blank default efforts when switching back to `Single` or `Intervals`, with a guard if efforts already carry logged/planned data).
  - Preserved unedited planned duration/distance across bulk dual-target segment completions (`Done round`, `Done: rest of these rounds/sets`, `Done: all intervals/sets/rounds`) via `preserveUneditedDualMetrics`, while keeping `v109` domain helper status-only invariants intact; aligned `GroupedActivityStepper` handlers on `segmentsRef.current`.
  - Fixed segment/round removal **Undo** closures to snapshot and restore `actualDurationMin`, `actualDistanceKm`, and `completedAsPlanned`.
  - Fixed History empty-edit pre-edit snapshot restoration inside `closeEditor()` (catching desktop sidebar and tab-switching exits cleanly) and isolated Demo transitions (`skipHistoryRestore`).
  - Fixed `A -> B -> A` swap reversions in `swappedOriginalExerciseMap` and `collapseTemporaryGymSwaps` so intermediate skipped sets are excluded and Repeat/Template drafts never duplicate the reverted exercise.
  - Isolated `ProgressView` `coach-loop-progress` `localStorage` preferences when exiting Demo Mode while on the Progress tab.
  - Rounded converted display weights in `strengthProfile` and `strengthRecords` (`140.4999 lb` → `140.5 lb`); fixed Finish-dialog `WorkoutDateDialog` return focus; styled top Sonner toasts with an opaque dark surface (`#1c1f1b`); enabled `Split rotation` button in Templates header during Demo Mode.
- **Tests & verification**: Added `tests/v139-pass2-fixes.test.ts`, wired `e2e/v138-iphone17-deep.spec.ts` into `playwright.config.ts` (`webkit-iphone17`) with Pass 2 Custom chip & Demo `localStorage` assertions, and added `docs/releases/V139-UPDATE-NOTES.md`.

## v138 — release

- **Pass 1 Exhaustive Audit & Live iPhone 17 QA Fixes**:
  - **Integrity & Transitions**: Fixed unplanned HYROX/FITLOG Discard returning to Today planned queue instead of deleting (`startedFromPlan` check), cleared session/exercise/set/activity notes & swapped replacements when reverting planned Discard, added History empty-edit pre-edit snapshot guard (`Back to History` restores emptied workout instead of saving empty state), cleared `skipped: false` on activity completion & added visible Skipped badge + Restore button, cleared `roundsDone` when switching Circuit → Grappling (`hadCompletedWork` preserved), and filtered out swapped originals in `supersetGroupExercises`/`supersetLabels`.
  - **Swaps, Activities & Intervals**: Preserved weight input on Weighted Dips swaps (`weightMode: "added"`), cleared swap metadata on `A → B → A` reversion, honored `plan_change` vs `gym_busy` in `collapseTemporaryGymSwaps`, fixed Custom activity mutually exclusive `Single`/`Intervals`/`Efforts` chips, fixed FORCE `efforts` completion sync on Add/Remove effort, preserved unedited dual metrics via `preserveUneditedDualMetric`, allowed matching planned `m:ss` when `actualDistanceM` changed, fixed `addGroupIteration` cloning editable pattern, reset as-prescribed segments when uncompleting, fixed Circuit single stepper/pluralization/unit-count toast/visible `+ Add station`/no-editable-round note, rejected invalid `quickTime`, fixed `"Show fewer"` with expanded row, and made interval Undo use exact delta-undo.
  - **Units, Rest Timer & Interchange**: Fixed `"Load not recorded"` to clear stale weights, rounded `lb ↔ kg` conversions to 2 decimals, added 0-remaining guard in Load & units, added `DecimalInput` null guards on rest settings, fixed `RestTimer` `−15s` + preserved `restFrom` + Demo `localStorage` guard, fixed Swim/Row `m` on `Done`, fixed FITLOG v3 `EFFORT` with omitted `MODE` (Example 6) & `ImportWorkoutDialog` category sanitization + `keepImportedDate` stability, omitted `NOT COMPLETED` on planned Coach exports, printed `"Weight unrecorded"` & Swim/Row `m` in History export, fixed `CoachDialog` mode preservation & toggleable `since` filter, and fixed `updateHyrox(..., "undo")` pause state + `HyroxSetup` await-before-close + bounds.
  - **Demo Mode Overhaul, Calendar & iPhone 17 Layout**: Overhauled Demo Mode (`effort` numbers instead of strings, zero `Math.random()`, all 10 Progress sections, Deadlift, warm-ups/RPE, per-hand DB, Superset, busy-gym swap, interval run, circuit, ruck, mobility, Sled/FORCE, completed HYROX, skipped & planned sessions, 3 templates + active split rotation, bodyweight/waist/benchmarks/events, and interactive Demo edits); upgraded Progress Calendar (Planned/Active/Skipped/Strength/Cardio markers, `Today` jump, inline `+ Log workout` on past dates & `+ Log bodyweight`); fixed Waist edit-date deduplication, Monthly Review pluralization/waist months/records table, Benchmark date reset, Conflict resolution free-text fallback, and Settings Demo backup verification disable; eliminated `458px` iPhone 17 horizontal overflow (`0px` across all views), `ResizeObserver` loop warnings (`rAF` debounce), Demo double safe-area insets, and `.hyrox-controls` bottom ghost gap.
- **Tests & verification**: Added `tests/v138-deep-fixes.test.ts`, `e2e/v138-iphone17-deep.spec.ts`, updated `tests/v101-demo-history.test.ts`, and added release notes at `docs/releases/V138-UPDATE-NOTES.md`.

## v137 — release

- **Loop 2 Code Audit & Live QA Final Fixes**: Fixed blank manual workout `templateWorkoutDraft` rep fallback when typing a load (`plannedWeight === null` preserves logged `actualReps` instead of `"8"`), keyed `swappedOriginalExerciseMap` by exercise ID so chained `A -> B -> C` swaps and duplicate exercise names compute skipped counts & collapsed swap labels accurately (`P-3`), fixed `N-2` completion/group Undo closures + History badge + `updateCardio` openness checks, and preserved `roundsDone` completion / cleared stale `completedAsPlanned` in `sanitizeActivityForTypeChange` (`N-1`).
- **Tests & verification**: Added `tests/v137-bugfixes.test.ts` and release notes at `docs/releases/V137-UPDATE-NOTES.md`.

## v136 — release

- **Loop 1 Code & Live PWA QA Fixes**: Restored `"Change unit label to kg/lb (keep number)"` inside **Load & units for remaining sets** (`#3`), excluded swapped-out original skipped sets from `workoutProgressCopy` and collapsed `ExerciseEditor` cards (`P-3`), derived interval/circuit completion cleanly when open intervals are added (`N-2`) while clearing stale `completedAsPlanned` summaries, kept `GroupedActivityStepper` move/duplicate/append ordering contiguous (`N-5`), cleared leaked `intervals` and preserved partial segmented duration on category change (`N-1`), eliminated top-toast overlap with sticky/fixed headers across all views, fixed orphaned `"More details"` grid placement in `CardioEditor`, wrapped `"No previous result"` cleanly on narrow iPhone viewports, and aligned `templateWorkoutDraft` positionally for duplicate names & blank workouts (`C-4` M27).
- **Tests & verification**: Added `tests/v136-bugfixes.test.ts` and release notes at `docs/releases/V136-UPDATE-NOTES.md`.

## v135 — release

- **Combined Analysis Fixes (`N-1`–`N-5`, `C-1`–`C-5`, `P-1`–`P-3`, HYROX)**: Sanitized Progress activity category changes (`N-1`), reset HYROX timers/splits on discard-to-plan, removed `Fill remaining` (`P-1`), compacted Mobility move rows (`P-2`), demoted `Save as template` in Finish (`P-3`), eliminated M27 template drift (`C-4`), restored visible Back labels in both editors (`C-1`), enforced 14-day history window in Coach Templates mode (`C-2`), stopped post-completion interval adds from reopening activities (`N-2`) with real legacy flat migration tests (`N-4`), froze logged/typed rounds on row removal & pattern edits (`N-3`), guarded History edit while active & preserved past plan dates & History tab highlight (`C-3`, `C-5`, `L-m6`), and brought `GroupedActivityStepper` up to `×N` + Duplicate/Move parity (`N-5`).
- **Second-Tier Parser, Validation & UI Polish**: Fixed FITLOG `WARM-UP`, `INTERVALS`+`MOVE` clobber, `TYPE` priority, specific `WORKOUT` date errors, trailing-cue interval parsing, repeat pattern `±15s`/presets + original plan subtitle, `#3` unit-label-only option, swap-excluded `skippedSets`, bounded `shortText`/`noteText`, queued `setState` edits, and typography/copy cleanups.
- **Tests & verification**: Added `tests/v135-analysis-fixes.test.ts` and release notes at `docs/releases/V135-UPDATE-NOTES.md`.

## v134 — release

- **Loop 2 Final Polish**: Fixed History segmented run `"Walking only: Not recorded · Not recorded"` regression, added contiguous-block reordering (`moveUngroupedSegmentAcrossBlocks`) so moving Warm-up/Cool-down across a repeat group never splits iterations, prevented completed segment `Plan` edits from corrupting `status` to `"modified"` with null actuals, brought `GroupedActivityStepper` (`swim`/`circuit`) up to `C3`/`C4`/`Build intervals` parity, and removed double `<select>` dropdown triangles in `NativeSelect`.
- **Tests & verification**: Added `tests/v134-bugfixes.test.ts` and release notes at `docs/releases/V134-UPDATE-NOTES.md`.

## v133 — release

- **Loop 1 Code & Live PWA Fixes (`C1`–`C12`, `B1`–`B7`)**: Fixed plan-origin leakage on repeated/replanned/active-template drafts (`C1`), activity-type change sanitization for `circuit`/`force` (`C2`), `IntervalTimeInput` mid-keystroke rewrite + uncompleted-pattern editing + `Did different?` restore + Undo reopen (`C3`–`C7`), plain-text interval parser edge cases + recovery walk rail (`C8`, `B2`), `+{step}` bodyweight/unit preservation (`C9`), Coach brief tab persistence across check-in actions (`C10`), Bike `speedKmh` History display + CSV/txt export + calendar scroll (`C11`), Finish dialog unfinished-activity summary (`B3`), 2-row `Templates` cards eliminating `Start`/`Preview` overlap (`B1`), Calendar `View session` styling (`B5`), unlogged interval display cleanup (`B6`), and WebKit overflow/dropdown/`<select>`/dialog polish (`C12`, `B7`).
- **Tests & verification**: Added `tests/v133-bugfixes.test.ts` and release notes at `docs/releases/V133-UPDATE-NOTES.md`.

## v132 — release

- **Correctness Fixes (`F-1`–`F-6`)**: Clean return-to-planned discard without tombstones (`F-1`), activity-type change sanitization (`F-2`), metres formatting below 1 km (`F-3`), Distance tile exclusion for `water_polo`/`circuit` (`F-4`), rowing pace hint (`F-5`), and clear working-set + warm-up progress copy (`F-6`).
- **Quality of Life (`QoL #1`–`#25`)**: Unified **Best lifts** card (`42d`/`All`, ratios, `× BW`, expandable `All lifts`) + 4 clean Progress defaults; auto-preview FITLOG import with 2-option destination toggle; remembered Coach `equipment`/`timeAvailable`, auto-mark-sent on Copy, and collapsed readiness/more-options disclosures; 15-type `Add activity` picker Dialog; configurable Settings weight steps + `Fill remaining` / `+{step}` buttons & `+30s` rest button; inline editable Mobility moves, Bike `Speed (km/h)`, Circuit builder + auto-complete; `Templates` inline `In split` + `↑`/`↓` controls; labeled `.plan-card` actions; clickable Progress calendar sessions -> History; `Save as template` in History & Finish dialog; single merged Today nudge; streamlined header/toasts/Finish dialog & concise copy.
- **Merged Interval Redesign (`Interval #1`–`#8`)**: Plan-ready `Build intervals` parser + live summary line; Warm-up/Work/Rest/Cool-down color left rails; always-visible rows with inline `m:ss` + metres editor, `−15s`/`+15s` & preset chips; `[⋯]` Duplicate / Move / Label / Skip / Undo / Remove; collapsed repeat group cards with logged-round floor & uncompleted-only pattern edits; auto-complete on final resolution; unified bottom `[Run | Walk | Rest | Other]` + `[Time m:ss] [Metres] [+ Add]`.
- **Tests & verification**: Added unit and WebKit E2E coverage in `tests/v132-qol-and-intervals.test.ts` and `e2e/v132-qol-and-intervals.spec.ts`. Release notes index every change by number in `docs/releases/V132-UPDATE-NOTES.md`.

## v131 — release

- **Focused Coach Brief & Template UX**: Added direct `Plan 2–5 workouts` and `Design templates` buttons on Coach (`coach-view.tsx`), tailored `buildCoachPrompt` in `templates` mode to emphasize athlete profile, goals, benchmarks, existing templates, equipment, constraints, and optional training log while omitting daily readiness (`Energy`/`Sleep`/`Soreness`) and queued plans, decluttered `CoachDialog`, and raised form/helper contrast.
- **Live Exercise Header & Planned Cards**: Shifted `rest` badge, Swap, Collapse, and Options controls right with compact mobile horizontal widths (`globals.css`) to give exercise titles more breathing room; restructured `.plan-card` into clean full-width title + action rows on mobile.
- **Bodyweight History**: Added **Bodyweight history** inside Progress (`progress-view.tsx`, `use-progress-actions.ts`) with chronological weigh-ins, per-entry deltas, inline Edit (weight/unit/date), and Remove + toast Undo.
- **Tests & verification**: Added unit and WebKit E2E coverage in `tests/v131-ux-and-bodyweight.test.ts` and `e2e/v131-ux-and-bodyweight.spec.ts`.

## v130 — release

- **iPhone 17 UI & Finish layout**: Replaced verbose live workout Back text with an icon-only back button (`aria-label` retained) and scaled workout titles (`0.95rem`); gave notes textareas `min-h-[5.25rem]` with bottom clearance (`py-3`, `resize-y`) and tightened Finish Workout dialog padding & `V. hard` chips to eliminate mobile text clipping; compacted `.plan-card` planned workout cards, wrapped `.today-streak-link`, and stacked `.split-next-card` with quick `Preview`/`Edit` links.
- **Coach Brief multi-workout & template modes**: Extended `Build coach brief` (`CoachOptions` + `coach-export.ts`) with `Next workout`, `Next 2–5 workouts` (configurable count and target schedule), and `Workout templates` (1–5 count, split style, duration) directives.
- **Swap, FITLOG diff & batch import fixes**: Updated `substituteExercise` (`B1`/`B2`/`M6`/`M7`) to keep load on same-equipment swaps and clear weight on equipment changes, copy `supersetId`, preserve `substitutedFor`, strip unconfirmed actuals, and collapse temporary `gym_busy` swaps in `repeatWorkoutDraft`/`replanWorkoutDraft`. Rewrote `import-diff.ts` (`M2`–`M5`, `M18`, `M20`) for symmetric ±20% load warnings, simultaneous load/rep jump alerts, `weightMode` mismatch notices, working-set history lookup, and mandatory review acknowledgment (`M17`). Added per-block recovery (`parseFitlogBatchWithRecovery`), inline date validation (`B3`), non-auto-submit mode tabs, Undo `splitRotation` restoration (`M8`), duplicate queue/date guards (`M10`/`M21`), and Demo import guard.
- **Modals, navigation, rest timer & muscle coverage**: Removed close-animation shell flashes in `Dialog`/`AlertDialog`, added SVG fallback in Progress `<Suspense>`, synced `data-active`/`aria-current` across primary tabs, prioritized manual muscle overrides (`M11`/`M15`), dismissed running rest timers on exercise finish (`M23`), persisted backup reminder snooze in `AppSettings` (`M13`), kept muted rest flash strictly opt-in (`M12`), and hid flash under `prefers-reduced-motion` (`M16`).
- **Tests & verification**: Added unit and WebKit E2E regression suites in `tests/v130-fixes.test.ts` and `e2e/v130-fixes.spec.ts`.

## v129 — release

- **Reusable templates & split rotation**: Added ordered `settings.splitRotation` (`app/domain/split-rotation.ts`), a Today **Next up in split rotation** card with `Start`, `Queue`, and `Skip day`, automatic split advancement when completing template-spawned workouts, `SplitRotationDialog` ordering controls, template `Preview` / `Queue for Today`, and automatic rotation cleanup on template deletion.
- **3-mode FITLOG import & progression diff**: Upgraded `ImportWorkoutDialog` with `Single workout`, `Week / multi-day` (1–14 blocks via `extractFitlogBlocks` / `parseFitlogBatch` with editable scheduled dates), and `Save as template` (with optional add-to-split toggle); added automatic multi-block detection in Single mode and per-lift progression diff badges (`computeExerciseImportDiff` / `summarizeWorkoutImportDiff`) comparing against your latest completed sets with ≥20% load or ≥6-rep jump warnings.
- **One-tap Swap exercise (busy machine)**: Added a header Swap icon button on active exercises, pattern- and muscle-matched `suggestedSubstitutions`, and a `gym_busy` flag carried into `workoutToText` (`temporary gym swap, keep original in plan`) while retaining set/rep/RPE/RIR prescriptions.
- **Personal notes vs. coach cues**: Workout-level `NOTES|` in FITLOG now import to `workout.coachNotes` and render as read-only `Session coach cue` separate from editable `Your session notes` (`workout.notes`); repeats/replans/templates preserve coach cues while Coach exports continue emitting personal notes only.
- **One-tap muscle mapping from Progress**: Extracted reusable `MuscleMappingDialog` and added tappable unmapped-exercise chips directly inside `StrengthCoverageCard` on Progress (`saveMuscleMapping`).
- **Smarter rest timer & 14-day backup nudge**: Added `shouldAutoStartRestForSet` to suppress auto-starting rest after completing the final open working set of an exercise, plus an optional `restTimerVisualCue` screen flash + vibration cue when rest completes while muted; added a quiet, 7-day-snoozable 14-day backup reminder on Today (`backupReminderState`).
- **Tests & verification**: Added unit and WebKit E2E regression suites in `tests/v129-features.test.ts` and `e2e/v129-features.spec.ts`.

## v128 — release

- **iPhone cold resume & modal fixes**: Lazy-loaded `@musclemap/assets` (`624 KB`) via `React.lazy` + `<Suspense>` (keeping offline precaching intact), added a zero-JS inline HTML/CSS launch skeleton in `index.html`, and deferred non-critical startup checks (`navigator.storage.persist` and SW registration) until after first paint (`M30`). Fixed clipped Workout Preview `Close` button on narrow iPhone viewports (`M29`), removed dialog zoom transforms that caused first-click shifts (`M2`), switched HYROX `Open session`/`Save for later` and FITLOG import actions to synchronous close with failure recovery toast (`M2`), bumped dialog `×` close buttons to 44×44 px (`M22`), guarded Escape during active date picking (`M14`), enabled responsive 3-column `.activity-basics` layout (`M21`), standardized ≥ 44 px `<details>` disclosure summaries (`M23`), and improved destructive menu text contrast with `--destructive-text: #ff7b82` (`M19`).
- **Navigation, offline & rest mute**: Connected active Today workouts to browser Back (`popstate`) and restored History scroll offsets when navigating Back from History edits (`M15`); exposed visible `Back to today` / `Back to History` labels; persisted rest-timer mute toggles to `settings.restTimerSound` (`M17`); re-armed `update-coordinator.ts` reconcile polling when `safe()` blocks restart after activation timeout (`M16`); bumped SW offline check timeout to 15 s and rejected failed/timed-out installs in `checkUpdates` (`M18`).
- **Persistence, conflicts & workout copying**: Filtered nested set/exercise/activity tombstones against the full merged set before compacting to 500 (`M4`); added timestamped LWW merging, prototype-key filtering, and portable-backup support for `exerciseAliases` (`M5`); refreshed stale pending field conflicts when remote/local values update (`M24`); updated `restoreBackup` storage write failures to set `localSaveStatus = "error"` (`M25`); guarded `finishWorkoutState` against `"planned"` and `"skipped"` workouts (`M26`); added an option to preserve past-dated FITLOG import dates on start; routed HYROX template/repeat/replan actions through `repeatWorkoutDraft` and `replanWorkoutDraft` (`M10`); and stopped `repeatWorkoutDraft` and mid-workout templates from promoting uncompleted drafts (`M27`).
- **Domain accuracy, FITLOG, CSV & UX**: Required non-rest completed segments in `hasCompletedActivityWork` (`M11`) and working (non-warmup) sets in `hasSessionWork` (`M3`); preserved planned summary duration/distance in `markTypedActivitiesComplete` and `GroupedActivityStepper` completion (`M9`); appended `hyrox_division` and `hyrox_total_time` CSV columns with dedicated HYROX summary rows (`M6`); refined fault-specific `suggestFitlogFix` messages (`M7`) and added `parseFitlogWithRecovery` to preview FITLOG blocks with line-skip warnings (`M8`); excluded HYROX splits from Run/Row/Circuit weekly cards while adding a dedicated HYROX card (`M12`) and deduplicating sessions by workout across all 15 activity types (`M13`); capped `trainingWeekStreak` `daysThisWeek` at `5/5`; unlocked `Build coach brief` in Coach at 0 goals; removed dual Quick Log `Done` labels; and added Delete confirmation for planned workouts plus `Undo` toast restoration for deleted sessions.
- **Tests & Verification**: Added `tests/v128-audit-fixes.test.ts`, `e2e/v128-regressions.spec.ts`, and `M1`/`M29` E2E checks.

## v127 — release

- **Security & dependencies**: Upgraded `zod` to `4.6.7` (0 production audit vulnerabilities); added bounded array, record-key (`<= 2,000`), and iterative object-freezing depth (`<= 64`) guards plus upper caps on waist (`<= 500 cm`) and load increments (`<= 1,000`), non-negative HYROX load counts/elapsed checks, and rejection of conflicting `completed && skipped` activities in validation.
- **PWA & offline reliability**: Sorted precache file walking deterministically and excluded `sw.js`, `robots.txt`, and `/index.html` static hijacking so offline subpath launches work reliably; fixed SW old-cache regex escaping (`/:\\d{5}:[0-9a-f]{20}$/`); enabled ES module bundling for Web Workers (`worker: { format: "es" }`); preserved post-activation update `intent` on timeout; deduplicated offline-ready polling with stale-response filtering and longer cellular-install wait; clamped midnight local-day timer delays; prevented infinite wake-lock retry churn on rapid OS revocations; added `restTimerSound` setting and safe AudioContext resume/interrupted/suspend cleanup.
- **Navigation, dialogs & editor locking**: Closing an active workout or History edit now hooks browser Back (`popstate`) and Today -> Training Calendar deep linking opens Progress Calendar cleanly; added `BroadcastChannel` release coordination + retries (`[100, 250, 500] ms`) + `"Try again"` button in `EditorGate`; fixed dialog date-picker interaction so overlay taps dismiss properly once picking ends, reset picker state on unmount, and aligned dialog/overlay stacking at `z-[60]`.
- **Storage, backups & sync**: Automatically prunes routine snapshots on `QuotaExceededError` before retrying saves (keeping safety checkpoints intact), surfaces `localSaveError` details cleanly, skips redundant idle visibility flushes, clears queued saves on rollback/reset, switches backup worker errors to explicit `WorkerStartupError` + `AbortSignal` + worker-side size guard, fixes dotted release comparisons (`v127.10 > v127.2`), filters workouts against the full tombstone set before compaction, merges bodyweight/waist by ID then date, guards prototype keys, and bumps resolved conflict timestamps across all synced sections.
- **Domain, interchange & FITLOG**: Normalized `exerciseKey` across Unicode accents/diacritics, gated `Rep PR` on prior sets at or below weight, fixed plural muscle rules (`Leg Curls`/`Hamstring Curls`/`Nordic Curls` -> Hamstrings, calves), deduplicated weekly activity session counts, preserved `hyrox` reset and active Blank targets in `workout-copy`, froze `runningSince` on finish, aligned `hasSessionWork` / `isWorkoutFullySkipped`, fixed summary activity incompleteness across History/CSV/Coach export, added FITLOG v3 `SUPERSET|<group>` support, rejected `RPE < 1` and hybrid `EFFORT`+`MODE|segments`, and fixed unclosed-tag detection and fix hints.
- **Workout editor, UI/UX & CSS**: Fixed Demo-mode 390px horizontal overflow containment, double WebKit `<select>` arrows, nested `<main>` landmarks, squished Settings backup icons, pre-backup `sessionsSinceBackup` and stamped backup downloads, template deletion confirmation dialog, synced Safe Example bullets, screen-reader `WorkoutVolume` spacing, single-instance superset plate visualizers, memoized prior-exercise lookups, mute toggle in `RestTimer`, HYROX control clearance, WCAG AA `--destructive` / placeholder / Gym Red contrast, 44px disclosure targets, and 2-line workout header progress wrapping.

## v126 — release

- Date-picker day taps no longer dismiss the Log bodyweight, Change workout date, or Export dialogs: the shared dialog primitive suppresses outside-click and Escape dismissal while a date or time input is focused.
- The reported modal traps (HYROX × close, coach-brief × close, HYROX Open session leaving the setup modal, FITLOG Save for later leaving the import modal) do not reproduce in WebKit: all four flows close correctly, so no code changed there.
- Segmented-run totals now agree across History, the Progress Runs card, Monthly review, and the coach brief: one shared summary-wins aggregation, so a run's walk intervals count toward the run and its summary stands over the segment breakdown.
- A FITLOG MODE line with extra values no longer rejects the whole block: the mode is kept, the extra values are ignored with a warning, and import errors now carry a one-line fix for the common AI mistakes.
- The editor back button reads "Back to History" when the workout came from History.
- A workout with nothing marked complete cannot be finished; duplicate exercise names warn when typed and in the finish dialog.
- Top toasts sit below the demo bar and the Undo-import bar instead of covering them.
- Backups over 10 MB parse in a worker so the page stays responsive; the 50 MB limit and all validation are unchanged. Settings now shows how many completed sessions have passed since the last backup.
- Manual actual reps are capped at 5,000, matching FITLOG.
- The coach brief is built as of its `today` date throughout: completed sessions, bodyweight, schedule, and strength records no longer leak in from after that date.

## v125 — release

- Planned workout skipping now commits through the durable save boundary and ignores non-planned sessions; History edit navigation restores the History URL and scroll position.
- Wake-lock resume resets bounded retries; iOS and Android icons now include an opaque 180px Apple icon and dedicated safe-area maskable assets.
- Confirmation dialogs open without a fade, Demo History actions show a touch-visible read-only cue, and Lift balance rows have extra note padding.

## v124 — published

- Discarding a workout now resolves the active session from live state and clears the editor (workout, history edit, quick-log focus) when it closes.
- Wake lock retries once more after a failed re-acquire instead of staying dead while the app stays visible; the release counter still resets on every successful acquire.
- Service-worker cache names are deterministic (release number, not a timestamp), so identical builds produce identical sw.js and no-op deploys stop re-downloading the precache; activation keeps the true previous release.
- Benchmark attempts sort by actual instant with an id tie-break, so equal-date attempts with different timezone offsets order correctly.
- Removes frame-ancestors from the CSP meta tag (ignored there), adds og:image/twitter:image, and adds a public robots.txt.
- Rest timer content now shares the workout column's centered 896px geometry, so the timer text aligns with exercise titles and Skip aligns with the card edge on phone and desktop; safe-area insets are per-side. The desktop rail shift for the timer bar was also dead code — a later rule reset it to full width — so the bar now actually starts at the rail on wide screens.
- Dialogs no longer fade in from transparent: the overlay dims instantly and the card enters with a fast scale only, so underlying rows stop bleeding through.
- Progress Strength subtitle wraps instead of truncating ("33 loaded sets · excludes bodyweight" now reads in full).
- GitHub Actions upgraded to Node 24 majors (checkout v7, pnpm v6, setup-node v7, upload-artifact v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5), all SHA-pinned.
- Adds an iPhone 17 (402×874) WebKit viewport check (overflow, rest-timer alignment, Finish reachability, 16px inputs, subtitle) and an Escape-closes-import regression test.
- Rest timer plays a short two-note chime at 0:00 while visible (Web Audio, unlocked on the first tap; the toast still fires without audio).

## v123 — published

- Fixes sync timestamp ordering, queued IndexedDB write retention, History editor cleanup, service-worker update timeout recovery, and iOS wake-lock/storage/local-day/rest-timer resume behavior.
- Hides the bottom tab bar during a live workout; the workout header's Back button is the way out, and the workout stays active and resumable from Today.
- Hardens offline navigation cache matching, safe-area spacing, numeric input behavior, CSP/SEO metadata, and Windows path handling in build chunking.


Release-specific design notes and QC live under [`docs/releases/`](docs/README.md). This file is the short index; it does not replace those detailed records.

## v121 — published

- Prominent Session effort in Finish Workout dialog: moved Session effort out of the collapsed bottom disclosure to a highlighted `.finish-effort-card` at the very top of `.finish-review`, with one-tap RPE chips (`6 · Easy` through `10 · Max`), custom decimal input, and immediate persistence to the workout even if the user taps `Keep training`.
- Dialog close button ergonomics: kept the visual `X` icon compact (`size-4` / `16×16px`) while adding `-m-2 p-2` invisible hit padding.
- PWA & iOS Safari improvements: explicit "Check updates" outcome messages in Settings (`"You're up to date"`, `"Update downloaded — use Restart to update"`, or failure notice); compact `● v121 Update` pill on Today when a service-worker update is waiting; iOS Safari `.mobile-nav` compositor re-anchoring and keyboard auto-hide; iOS predictive-keyboard attributes (`autoComplete="off"`, `autoCorrect="on"`, `autoCapitalize="sentences"`, `spellCheck`, `data-form-type="other"`) preventing Contact Name autofill bars in notes; skip-to-content link; manifest metadata (`lang`, `dir`, `categories`, `screenshots`, `shortcuts`); Safari/Home Screen multi-window update guidance; and Rollup `manualChunks` bundle splitting.
- Workout editor, domain & history fixes: consistent working-set numbering after warm-ups (`W1, 1, 2`) in `HistoryView`, `planDifferences`, and `trainingCsvRows`; multi-activity `openActivityIds` state so opening a second activity no longer collapses the first; effort rest-timer `effort.id` tracking; weight-step reference set fallback to first uncompleted set; `substituteExercise` preservation of `plannedRpe`, `plannedRir`, and `unit`; `repeatWorkoutDraft` fallback to planned duration/distance and `replanWorkoutDraft` cleanup of import fingerprints, tombstones, and cardio performance stats; Undo tombstone cleanup for sets, exercises, and activities; Swim `GroupedActivityStepper` consistency; HYROX action-specific debounce; HYROX preview in `SavedPlanPreview`; and single-entry bodyweight grammar in `MonthlyReviewContent`.
- See [v121 update notes](docs/releases/V121-UPDATE-NOTES.md).

## v120 — published

- Fixed iOS Safari / Home Screen PWA native date-field overflow by disabling the problematic WebKit appearance sizing path, retaining the native `type=date` picker, restoring border-box width constraints, and reserving a line-height for the date value. Reset WebKit's internal date-edit padding. Added regression assertions and bumped `APP_RELEASE` to v120.
- See [v120 update notes](docs/releases/V120-UPDATE-NOTES.md).

## v119 — published

- **Post-release maintenance:** Removed automatic next-set reps focus after Done (the keyboard now opens only when validation focuses the current reps field for a rep-range confirmation); constrained all native date inputs and field labels to their parent width, including the workout-date dialog. Added regression checks. Version remains v119.

- Synchronized skipped-set count and qualifier: exercise card headers now mirror the workout header progress format (e.g. `2/2 sets · 1 skipped` or `0/2 sets · 1 skipped`) via `exerciseProgressCopy`, updating in lockstep across skips, unskips, additions, and removals.
- Segment-free circuit guidance & grammar: added `.routine-rounds-helper` copy (`X rounds logged · Tap Done / Mark complete when finished`) to clarify the finish workflow, and fixed singular/plural grammar across round counters and toasts (`1 round done` / `1 round logged`).
- Fractional minute rounding: applied `formatMeasure()` to planned duration and distance in plan differences, finish workout summary, and coach export, eliminating raw repeating IEEE-754 decimals (e.g. 40 sec planned interval displays cleanly as `0.67 min`).
- Progress honesty for unrecorded distances: omitted the `0 km` / `0 mi` prefix in Progress and weekly activity cards when distance was unrecorded, honestly displaying `1 session · 2 min · distance not fully recorded`.
- Root README FITLOG:3 alignment: corrected field order in root `README.md` to `WORKOUT|name|YYYY-MM-DD` with `MODE|summary` on run blocks, and added an automated parser test ensuring all fenced documentation examples pass validation with 0 errors and 0 warnings.
- Primary tab navigation hardening: clicking primary navigation tabs (Today, History, Coach, Progress, Settings) in either the desktop rail or mobile bottom bar while a workout editor is open cleanly collapses the active editor into the "WORKOUT IN PROGRESS" state on Today and immediately transitions to the chosen tab, identically in fresh empty profiles and populated logs.
- Honest QC reporting: updated release-gate reporting to accurately state: "All 7 release-check stages passed with zero test or ESLint failures/warnings (non-blocking Vite bundle-size notice only)".
- See [v119 update notes](docs/releases/V119-UPDATE-NOTES.md).

## v118 — published

- Counter honesty & undo synchronization: when any set, segment, or effort is undone ("Mark incomplete") or skipped, the status bar immediately recomputes to clear "All work complete" and cancels any active rest countdown timer, keeping header counters (e.g. 2/3 sets) and status bar 100% synchronized.
- Set count reconciliation: reconciled set denominator across workout header and exercise cards when sets are skipped, displaying explicit skipped qualifiers (e.g. `0/2 sets · 1 skipped` in header and `0 of 2 sets active (1 skipped)` on cards).
- Direct Unskip action: single-tap direct unskip restores skipped sets directly to pending (0 done) in both Review and set row menu without passing through a false "Done" state.
- Run quick-add minutes cleanup: interval duration input in running session builder uses neutral `—` placeholder and clears cleanly, preventing stale value reversion.
- Station circuit completion helper: scannable status text (`N rounds logged · Tap Mark complete when finished`) and an explicit `Mark complete` button clarify open-ended station circuit completion.
- Partial effort aggregation protection: `performedDuration()` and `performedDistance()` return null when any completed effort is missing its duration or distance measurement, guaranteeing partial sums never present as complete totals.
- Realistic numeric upper bounds: enforced validation limits on imported FITLOG values and stored state (load <= 5000, duration <= 10080 min, distance <= 1000 km, reps <= 5000, sets <= 500).
- Immediate exercise rename synchronization: renaming an exercise flushes synchronously to the active workout draft on change and blur, ensuring Today's "Next:" summary reflects the new title immediately.
- Compact mobile rest timer clearance: when rest countdown timer is active on screens <= 640px, header padding compacts and secondary subtitles collapse to preserve clean clearance beneath Dynamic Island.
- Modal backdrop dimming & nested stacking: dialog backdrops enhanced with `bg-black/80 backdrop-blur-sm` and child dialogs (`WorkoutDateDialog`) use `z-[60]` layering to prevent background chrome collision.
- Auto-close bodyweight modal: bodyweight logging dialog cleanly closes upon save.
- Tab navigation resilience & History click isolation: primary navigation tabs reliably switch views and gracefully collapse in-progress workout drafts to the Today card; `e.stopPropagation()` prevents clicks in History card details from bubbling.
- FITLOG v3 safe example & truncation diagnostic: updated safe import example to canonical `[FITLOG:3]` with `MODE|summary` and added targeted diagnostic errors when AI output cuts off before `[/FITLOG]`.
- Manual swim intervals & mobility shortcuts: enabled structured interval adding for manual Swim sessions and verified Mobility quick-log shortcut support.
- See [v118 update notes](docs/releases/V118-UPDATE-NOTES.md).

## v117 — published

- Mobile export date-filter layout fix: post-release hotfix (`fc760d6b`) containing the History export date-filter inputs within screen bounds on compact mobile viewports without horizontal shift.

- History export input alignment: eliminated the rightward offset of the `From` and `To` date rectangles in the export dialog. Formatted date inputs into a balanced 2-column mobile grid with block-level labels and native left-aligned date text (`[color-scheme:dark] text-left`), keeping `Exercise` spanning full width below.
- Import safe example refined: replaced duplicate example actions with a single "Load a safe example" action (removed "Load a segments example"). The sample now showcases Bench Press, Leg Press (demonstrating the new compact plate visualizer), an interval run (`4 x (3 min run / 1 min walk)` with pace and notes), and mobility.
- Subdued active interval button: softened `.stepper-done-current` font weight from extra-bold 800 to a clean semi-bold 650 with balanced text sizing (`.84rem`), preventing long interval names like `Done: tempo cruise 4 min 1 km` from standing out too aggressively.
- See [v117 update notes](docs/releases/V117-UPDATE-NOTES.md).

## v116 — published

- Rest interval options alignment & offset: eliminated the shifted/clipped left-offset popup when tapping the rest interval (e.g. `120s rest`) in strength exercises. Positioned `.exercise-options-row` relative to `CardHeader` spanning `left: 12px; right: 12px; width: auto; max-width: 400px;` so it stays fully inside the card and never clips text on iPhone screens.
- Dialog backdrop margins restored: changed `[role="dialog"] { max-width: 100vw; }` to `max-width: calc(100vw - 28px); margin-inline: auto;` so dialogs like Import Workout and Build Coach Brief show visible darkened background borders on both edges instead of stretching edge-to-edge.
- Three-dots menu collision safety: added `align="end" sideOffset={6} collisionPadding={16}` to strength, activity, history, and workout header three-dots menus, preventing them from extending off the right edge of the screen.
- Coach Dialog Close button overlap: added `pr-12` to `DialogHeader` and moved `Clear today's fields` into the dialog body directly above `Today's readiness & context`, preventing any collision with the top-right `X` close button.
- Leg Press plate visualizer: simplified plate loading display to render each unique plate denomination as a single disc badge with multiplication syntax (e.g. `[45 disc] × 8 360 lb total`) without long repetitive disc rows.
- See [v116 update notes](docs/releases/V116-UPDATE-NOTES.md).

## v115 — published

- Leg Press plate calculator: exercises matching Leg Press now display a plate breakdown calculated directly from total weight loaded (assuming 0 collar weight) using grouped multiplication syntax (e.g. `45 × 7 lb`, `45 × 6 + 25 lb`, and symmetric per-side counts when even).
- Import preview alignment & spacing: eliminated awkward nested margins (`.preview-nested`); styled repeat items with a lime border accent flush with card margins; placed the Category selector inline with activity titles to keep lower cards visible.
- Expanded Coach training ranges: added 2, 7, 14, 30, and 60 days to Quick update in Coach view, and added 2 and 60 days to training history options in Coach brief builder (for both existing and new chats).
- History export containment: locked horizontal overflow across `html`, `body`, and dialogs (`overflow-x: hidden; touch-action: pan-y`) so opening or viewing export text cannot shift or wobble the screen on iPhone.
- Compact Coach Brief Builder: condensed dialog headers, grouped readiness into a 2-column mobile grid, and reduced vertical height.
- See [v115 update notes](docs/releases/V115-UPDATE-NOTES.md).

## v114 — published

- iPhone 17 PWA & Dynamic Island: updated safe-area top fallback from 56px to 59px for iPhone 14 Pro/15/16 Pro/17 Dynamic Island dimension; added `-webkit-touch-callout: none` and `user-select: none` across workout cards and navigation to prevent accidental gym selection.
- Touch ergonomics: updated Discard button to 44px min touch target meeting Apple HIG requirements.
- Visual hierarchy: replaced nested borders on station rows and AMRAP items with subtle surface luminance shifts; eliminated duplicate inner round title on circuits.
- Distance on interval runs: interval-based runs/bikes/swims now show the Distance input beside Minutes to easily record total distance at session finish.
- See [v114 update notes](docs/releases/V114-UPDATE-NOTES.md).

## v113 — published

- Import preview (`previewSegmentRows`): repeat groups now render a `Repeat Nx` heading followed by each interval or station on its own separate dark card row.
- AMRAP & rounds stepper: routine circuit prescriptions (`12 min AMRAP: ...`) split into a heading and numbered exercise rows (`.amrap-plan`); routine and segmented circuit rounds counters use a single-row `[ - ] N rounds done [ ✓ ]` stepper.
- Compact activity cards: `Minutes` and `Activity options` / `More details` sit side-by-side on one row (`.activity-basics-row`) and expand full-width below when opened; Sled/Force efforts use inline icon buttons on a single row; activity `Done` buttons display `✓ Done · 12 min` visually while keeping the full name for screen readers.
- Focus auto-advance fix: completing a strength exercise or activity in a workout now automatically opens the next incomplete block even when the workout has only one strength exercise.
- Shorter Coach & Import copy: simplified the Paste FITLOG dialog description to one sentence and updated the visible `exampleFitlogV3()` block in Coach view to a clean strength + easy run example while keeping the full v3 spec on `Copy format`.
- See [v113 update notes](docs/releases/V113-UPDATE-NOTES.md).

## v112 — published

- Coach view `"Need the FITLOG format?"` fix: `.coach-quick-controls` wraps cleanly, `.coach-format-disclosure` prevents horizontal bleed, and `.fitlog-example` wraps long lines inside a dark code box so expanding the format guide never overflows iPhone screens. Remaining `"part"` wording in `FITLOG_V3_INSTRUCTIONS` replaced with `"interval"` / `"interval or station"`.
- Card visual consistency: Import preview segment/effort items, `.run-plan`, `.activity-instructions`, and `.activity-effort` rows now use dark card surfaces matching Strength sets instead of plain text or `.coach-cue` styling.
- Segmented circuits & swim: stations under `Round N of M` and intervals under `Set N of M` render on separate rows (`.stepper-unit-station-row`) instead of one run-on line; added `Undo round` alongside `Done round` in a compact `.stepper-rounds-bar`; tucked the per-round/per-station list into a collapsible `Rounds & stations (N rounds)` disclosure without duplicate per-station `Done:` buttons; suppressed duplicate routine-rounds counter when segments exist.
- Sled / Force (`efforts`): logging different numbers via `"Did different"` immediately updates the main top row text to show the performed weight/distance/reps while keeping `· prescribed ...` visible alongside it.
- Header collapse & focus flow: replaced the full-width top `Collapse` bar inside cards with a compact `<ChevronUp />` arrow button next to `...` in the card header; added one-block-at-a-time auto-advance and `"Collapse other blocks"` / `"Focus current block"` in the workout editor; styled routine `Undo round` as a button; enabled multi-line wrapping on `.activity-editor button` and `.stepper-done` so long activity names never clip.
- Simplified settings: removed the `Logging style` dropdown from `More details` (keeping `loggingStyle` in the data schema and `+ Add effort` on blank `force` blocks).
- Data & export fixes: `repeatWorkoutDraft` and `replanWorkoutDraft` reset `roundsDone`; `completion.ts`, `history-view.tsx`, and `coach-export.ts` include routine `roundsDone > 0`; `coach-export.ts` preserves activity-level prescribed duration for rep-based segmented circuits; `weekly-cards.ts` checks `flagMinutes` before displaying `0 min`; `fitlog.ts` strips whitespace-padded `REPEAT |` / `SEGMENT |` lines from `v1Body`.
- See [v112 update notes](docs/releases/V112-UPDATE-NOTES.md).

## v111 — published

- Plain-words sweep (Paul's v109 phone-test review: "Idk what parts mean"): every user-visible stepper string drops "part"/"parts". The generic stepper uses "Interval" ("Interval N of M", "Add interval", "Show all · N intervals", "All N intervals resolved"); circuits keep "Round", swim keeps "Set"; ungrouped circuit units show their station plan text; "Complete unknown parts" becomes "Done: rest of these rounds/sets/intervals" (plural, because the footer completes the whole group). Unlabeled "other" segments read "Interval" instead of "Part". Coach export and History keep the legacy "N of M parts done" count label — the sweep covers the steppers, not those views.
- Quick-add for manual logging: the generic stepper gains an inline row — Run / Walk / Rest / Other chips, one minutes field, one Add button. Add appends the interval and leaves the row ready, so "5 min run, 5 min walk, 4 min run" is three quick taps plus typing, with no form navigation and no per-interval save round-trip. "Add intervals" now opens the stepper on an empty list instead of inserting a blank interval, so chaining starts clean. Tapping an existing interval still expands it for inline duration/distance editing. Grouped steppers keep their Add button; quick-add there was judged not to fit without complicating the set/round cards, so generic stepper only.
- Circuit redesign: station lists are always visible — no Show-all hiding for circuits. One "Done round" action completes the current round's unknown stations; a rounds-done counter ("N rounds done") is always visible; reaching the prescribed round count completes the activity (its toast Undo reopens it); "Add another round" appends a cloned round from the pattern, so rounds are unlimited; "Done: all rounds" + Undo toast kept. Swim keeps its set-card flow — only the spacing fix below.
- Swim spacing fix: each set row is its own padded block (grid, 8px gap, 10px padding; title/status/action 12px apart), so title, status, and Done can never glue into "…doneDone: Set 1". The per-unit "N of M parts done" micro-counter is gone entirely; multi-segment progress lives in the group footer ("Repeat group · X of Y sets done · A of B segments done").
- Routine (segment-free) circuits: the "What I did / rounds" notes stay prominent, plus a rounds-done counter — "Done round" button, "N rounds done" display, a minus control to remove one, Undo toast. Storage is a new OPTIONAL `roundsDone` number on the activity: old-shape activities load fine without it, new-shape activities round-trip, older builds ignore it (activity schemas passthrough unknown fields), completing the activity keeps the count, and evidenceVersion is unchanged.
- Mobility density: same content, less space — move rows go from 10px/12px padding to 6px/10px with tighter gaps and smaller type, and moves no longer stack to two lines on phones (the narrow-screen single-column override is gone).
- Effort completed state: the check never glues onto the plan text. Each effort row is now a leading slot (number, or a check when done) + the plan as its own element + a plain "Done" action slot that reads "Done" in both states, so nothing shifts on completion; tapping Done on a completed effort undoes it. 44px targets kept. The grouped current card was checked too: its plan text and Done action were already separate elements, so it needed no change.
- Simpler stepper chrome: the default view shows only the current card + dots + Done + Show all (plus quick-add on the generic stepper, and the rounds counter / Done-all / station list on circuits). Repeat is a per-group one-tap button — "Repeat this round" / "Repeat this set" / "Repeat this interval" — acting on its own group directly; the selection step is gone entirely (no checkboxes, no "Repeat selected pattern xN", no "Repeat count (2–50)" input, no pattern helper text). Complete-all for generic/swim now lives behind Show all; circuit "Done: all rounds" stays visible.
- Small semantics unification: a round/set counts as done when nothing in it is unknown and at least one station was done — a round with a skipped rest is a finished round; an all-skipped round is skipped, not done. This keeps the circuit counter, the dots, and the group footers in agreement.
- Deliberate non-changes: no FITLOG v3 parser or prompt changes, no strength-logging changes, no totals/labels arithmetic changes, no Done-semantics changes beyond the circuit prescribed-count completion above, no segments-exist rule change, no post-session card changes, no yoga rejection change, no mobility pose cards or per-move status (decision still open), no evidenceVersion bump, no new infrastructure, accounts, cloud sync, AI keys, or paid APIs. Synthetic fixtures only.
- See [v111 update notes](docs/releases/V111-UPDATE-NOTES.md). Published from `main` at `601b795`; GitHub Pages workflow run #67 passed and deployed.

## v110 — built, not submitted

- FITLOG v3 parser (spec v2 §8): new `[FITLOG:3]` envelope extending the v2 parser (shared segmented implementation, not a copy). SEGMENT gains an optional label field (`SEGMENT|kind|duration|distance|label`) stored in the existing v108 `ActivitySegment.label` — no new stored field, no evidenceVersion change. The 4-field form still parses in v3; a 6th field errors; labels cannot contain `|` or newlines.
- Post-session rule extended in v3: SEGMENT lines rejected in yoga, grappling, soccer, and water_polo (exact post-session message pattern from the v108 follow-up) and in mobility (MOVE lines only). Rejection is checked after segment re-attachment, so REPEAT-built segments are caught. UI segments-exist rule unchanged (already-stored segmented activities still render). Under v2, only yoga is rejected, as before — old v2 blocks import exactly as before.
- AI prompt unification: `buildCoachPrompt` defaults to v3 in both modes (full v3 instructions for new briefs, condensed v3 reminder for continuing briefs); the duplicated v1+v2 OUTPUT FORMAT sections are gone — exactly one OUTPUT FORMAT section, and it is v3. V3 instructions carry a per-block don't-miss-fields checklist, INTERVALS scoped to summary-mode runs, circuit rounds with labeled stations, swim sets in m, and the post-session/mobility rules.
- Coach view: single "Copy v3 format" button replaces the v1/v2 buttons, plus a "Copy new profile paragraph" button for the updated `DEFAULT_COACH_PROFILE` format paragraph (INTERVALS scoped, circuit/swim/post-session rules); the app never rewrites a stored profile. Import dialog text names v3 and notes v1/v2 still import.
- Deliberate non-changes: no mobility pose cards (decision still open), no segment reorder, no circuit station results, no FORCE result rows, no v108/v109 stepper changes, no strength or totals changes, no new infrastructure.
- See [v110 update notes](docs/releases/V110-UPDATE-NOTES.md). Built locally only — NOT pushed, NOT deployed. Paul submits when he approves.

## v109 — built, not submitted

- Grouped steppers (spec v2 §7) reusing the v108 stepper engine: circuit activities WITH segments render a round stepper (one REPEAT iteration = one round; "Round N of M" + compact station list; "Done: Round N" completes only that round's unknown parts; "Done: all rounds" on the stepper), and swim activities WITH segments render an interval stepper (one iteration = one set; set cards list intervals compactly as label + distance + time; ungrouped segments are individual interval cards; "Done: Set N" / "Done: <plan>" / complete-all, same Undo/toast patterns). Show all lists units expandable to stations, with tap-part expansion for duration/distance actuals; group footers, Add part, and Repeat pattern keep working in Show all.
- View selection: only circuit/swim WITH segments get the grouped stepper; all other types keep the generic v108 stepper exactly as-is; circuit/swim WITHOUT segments keep their current routine/summary views, with no "Add parts" button added for circuit/swim.
- Circuit is prescription-and-completion only: actual station reps/load are NOT stored (no station-result model); differences go in notes. AMRAP is unsupported (no fixed rounds) and stays summary + notes; segment-free AMRAP activities are untouched by construction.
- v108 rules unchanged: unit completion touches unknown parts only; skips never auto-complete; as-prescribed stays labeled as prescribed; activity completion stays independent of parts completion.
- Deliberate non-changes: no mobility pose cards (Paul's decision pending), no v110 (no FITLOG v3 parser, no AI prompt changes, no v1/v2 parser edits), no stored-field changes, evidenceVersion stays 2, no new stored fields, no strength-logging or totals/labels changes.
- See [v109 update notes](docs/releases/V109-UPDATE-NOTES.md). Published from main at `1eb6e7b`; Pages run #65 passed and deployed.

## v108 — phone layout fixes (follow-up build, same version stamp)

- Stepper layout rules added (v108 shipped the stepper classes with no CSS, so phones fell back to browser defaults): current-part card with plan on its own line and intensity on its own quiet line, visible progress dots, Show-all rows that don't collide, 44px Done buttons kept.
- Import preview: Category control full-width under the activity name, same position for every block, no truncation.
- Effort rows: plan shown once per row; completing an effort keeps the same button in the same place with the checkmark added in place.
- FITLOG v2 parser now rejects yoga blocks with SEGMENT lines ("Yoga is recorded after the session: use MODE|summary with DURATION and NOTES, not SEGMENT lines."); summary yoga unaffected; already-stored segmented yoga still renders rather than hiding data. Grappling, soccer, water polo unchanged.
- Backup "newer release" comparison now understands dotted versions (v108.1, v108.2), so the warning fires correctly across patch releases.
- See [v108 follow-up update notes](docs/releases/V108-FOLLOWUP-UPDATE-NOTES.md). Published from main at `f019ab1`; Pages run #64 passed and deployed.

## v108 — interaction foundation

- Interaction foundation (spec v2 §3): the segment table is replaced by a stepper — current card + "Part N of M" text + progress dots + Show all compact cards, labeled "Done: <plan>" actions, tap-part expansion for one part at a time, "Complete all remaining as prescribed" on the stepper, and Undo for every Done tap. "Edit detail" is deleted; Add part and Repeat pattern live in the Show-all footer.
- Post-session cards for yoga, grappling, soccer, and water polo (duration + visible notes + labeled Done) when no segments exist; any activity WITH segments always shows the stepper. Mobility is a session card (moves read-only + duration + visible notes + labeled Done); pose cards pending Paul's decision.
- Slim effort rows for force: plan as text + labeled check + "Did different" behind a tap; prescription stays behind "Edit prescription".
- Import preview lists parts compactly (one line per part, one collapsed line per repeat group, labels shown) instead of a single segment count.
- Move up/down for exercises and activities, operating on blockOrder (never the arrays), disabled at the ends, with "Moved up"/"Moved down" toasts.
- Optional ActivitySegment.label end-to-end (model, tap-part edit, cards, preview, coach export, History) with |/newline rejection in the UI. No FITLOG v3 parser in v108: labels come from UI edits only; v1/v2 parsers untouched.
- Activity completion stays independent of parts completion: final part done does not complete the activity, all-skipped is not complete, adding a part to a completed activity reopens it. As-prescribed values stay labeled as prescribed, never presented as measured; modified-without-actual contributes nothing for the missing measure.
- Compat: old backups import unchanged; v108 labeled backups import in v105 verbatim (its activity schema is passthrough and its loader spreads whole activities — labels preserved opaquely, not stripped; v105 has no segment UI). Release bumped to v108; release-gate tests updated for the new stamp.
- See [v108 update notes](docs/releases/V108-UPDATE-NOTES.md). Published from main at `8bfcdbb` (release `6e64f64` + e2e fix); Pages run #63 passed and deployed.

## v107 — published

- Fixes the v106 analysis findings: Repeat no longer destroys pattern-row data; group taps mark typed actuals as Measured; mark-typed-complete leaves segmented activities unfinished while unknown parts remain; "Not fully recorded" reaches weekly cards, Progress/Review text, summaries, and CSV; coach export keeps detail fields for segmented sessions and groups repeat lines; History badge and run-only lines restored; plan review compares segment plans; repeat/replan reset segments; segment editor scoped away from efforts activities; finish review shows mismatch notes; phone-width segment touch targets.
- FITLOG v2 parser corrections: nested-repeat error, projected expansion cap, 24-hour clock cap, first-tag dispatch, sequential repeats, REPEAT before MODE, pre-pass TYPE validation, distinct v1/v2 fingerprints, mixed-error line attribution, and prefix-line warnings instead of silent strips. Import dialog and preview now surface v2.
- Default backups no longer store a quick-log list, restoring v105 import compatibility; Restore-defaults and undo-blank-start leave it unset. Explicitly ticking walk in Settings still stores it by choice.
- See [v107 update notes](docs/releases/V107-UPDATE-NOTES.md) and [v107 QC](docs/releases/V107-QC.md). Published from `main` at `d20e6bb7c28e96d395541dbdf2cc3f649e68ee1b` (v107 release `c4511c5` plus a CI test-import fix); GitHub Pages workflow run #60 passed and deployed.

## v106 — release candidate

- Adds release stamps to backup exports, a one-time restore acknowledgment for backups from a numerically newer release, and validation passthrough for future movement and effort fields. Legacy skipped cardio is excluded from completed training evidence.
- Adds optional segmented cardio logging, per-part completion and measured-result rules, run/walk-specific totals, repeat groups, a quick-log detail editor, and the strict FITLOG v2 parser. FITLOG v1 remains supported.
- See [v106 update notes](docs/releases/V106-UPDATE-NOTES.md) and [v106 QC](docs/releases/V106-QC.md). Deployment status will be recorded after the release gate and Pages workflow complete.

## v105 — published

- Finish review edits now stay on the candidate workout, and choosing to mark typed activity results complete does not alter the draft until Save. Cancelling the review discards that candidate cleanly.
- The unfinished-work detail list now uses the same open-activity rule as its count. A DOM regression covers cancel/retry, session effort and notes retention, and a 10 km / 19 min warning requiring explicit confirmation.
- Saved-workout toast and Progress empty-state wording now match the action and control labels.
- Release records document the v104 upload recovery and the v104 second-review data-loss finding and correction.
- Published from `main` at `b8f169139f09e412872f65e70126197382c2c9ac`; GitHub Pages workflow run #56 passed and deployed.

## v104 — published

- Whole-rep validation now applies to strength estimates and volume, including legacy completed records with decimal reps.
- Unusual distance/time checks include entered effort results before completion, and the unconfirmed-results prompt proceeds through the standard finish review.
- The release gate adds a mobile-sized WebKit smoke check for bottom navigation, content clearance and repeated tab switching.
- PWA and Flutter projects carry matching shared training-rule fixtures for actual reps, completing prescriptions and lifting volume.
- README, license status and release guidance are clarified. Published to GitHub Pages from `main` at `6fb1537a0c9e575b09c2b07b08937afe52d510d1` after the release gate passed.

## v103

- Added warnings for implausible cardio distance/time pairs and a choice for entered results that were not marked complete.
- Rest timer Next advances past earlier unfinished blocks; warm-up labels start at W1 and working sets at Set 1.
- Clarified starter removal and the new-log quick-log defaults. Optimized handling of long FITLOG trailing separators.
- GitHub's `main` identifies itself as v103 at `c3c6002d58a674f41e5731d2b49fa7003b0fc6cf`.

## v102 and earlier

- [v102](docs/releases/V102-UPDATE-NOTES.md): activity plausibility warning, consistent completion counts, and first-run guidance.
- [v101](docs/releases/V101-UPDATE-NOTES.md): first-run demo/setup, completed counts, and quick-log defaults.
- Releases v94–v100 and earlier are indexed in the [release archive](docs/README.md).
