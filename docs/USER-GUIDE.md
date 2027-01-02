# Coach Loop user guide

Detailed instructions. For a short overview, see the [README](../README.md). The same basics are in the app, with a ring that shows what to tap: **Settings → How to use the app**.

- [First-time setup](#first-time-setup)
- [The coaching loop](#the-coaching-loop)
- [Features](#features)
- [Your data, privacy and backups](#your-data-privacy-and-backups)
- [FAQ and troubleshooting](#faq-and-troubleshooting)

## First-time setup

### 1. Write your coach profile

**Settings → About you.** Tap **Use starter guidance** for a template, then edit it. Good things to include:

- Training background and activities you enjoy
- Long-term goals (stronger, bigger, faster, more endurance)
- Usual schedule, equipment, and time limits
- Limitations and lasting preferences (short warm-ups, preferred session length)
- How you want to be coached: explanations, progression style, workout format

> [!TIP]
> Keep **lasting** context here. Put **today's** sleep, soreness, energy, and schedule in the summary for your AI instead.

> [!WARNING]
> Only include details you're comfortable sending to your chosen AI.

### 2. Rank your goals

**Settings → Goals and dates.** Add specific goals. Tap a goal to change, move or remove it, or drag its handle to reorder. **Your most important goal goes first.**

Example order: strength → muscle growth → running endurance. Tell your AI to respect the ranking when goals compete for time or recovery.

Need ideas? Expand **Example goals** to try a consistency, strength, or cardio draft. Edit it for your own baseline and schedule, then tap **Save**. Cancel adds nothing; examples never replace your existing goals.

On first launch, answer **What are you doing today?** Pick **Lifting** for three ready-made first workouts (or choose your own), **Run, bike or sport** to log time and distance, or **I have a plan** to paste one from a chat or a coach. **See an example log** opens a separate demo; its edits are gone when you leave. **Restore a backup** brings back a saved log, and **Skip for now** opens an empty one.

On **Coach**, **What is in it → See or change** shows your ranked goals and has **Edit goals**.

### 3. Set workout defaults

**Settings → Workout defaults:** pounds or kilograms, usual rest time, bar weight.

Already have a backup? Restore it with **Settings → Backup and restore → Restore a backup**.

### 4. Start your first AI chat

1. On **Coach**, tap **What is in it → See or change**, then **All options and templates**.
2. Choose **Start a new chat** (includes your full profile and goals).
3. Add how you feel today: energy, sleep, soreness, limits and what is coming up.
4. Copy the summary and paste it into a new conversation in your AI of choice.
5. Discuss your goals, then ask for your next workout as **one** `[FITLOG:3] ... [/FITLOG]` block, following the instructions in the summary.

After that, **Coach** is enough: choose **My next workout**, **A week of workouts** or **Talk about my results**, pick how many days of training to include (7, 14, 30 or 60), then tap **Copy for AI**.

## The coaching loop

Ask your AI → import the plan → log what you actually do → review → send your next summary.

| Step | What you do |
| --- | --- |
| **1.&nbsp;Ask** | Send your summary to the AI and discuss the next session. |
| **2.&nbsp;Import** | Copy the AI's **complete** FITLOG block. In **Coach → Paste workout** or **Today → Import workout**, paste it and check the preview before starting or saving. Asked for several workouts or templates? They come in one box: copy it once and paste it once. |
| **3.&nbsp;Train** | Log actual reps, loads, effort, and activity results. Mark work complete as you go. If you change the plan, log what you really did. |
| **4.&nbsp;Review** | Check **History** and **Progress**. Download a backup regularly. |
| **5.&nbsp;Continue** | On **Coach**, tap **Copy for AI** and paste it into the *same* conversation. Use **All options and templates → Start a new chat** whenever the AI needs the full background again. |

### Brief shortcuts

- **Mark sent** records that you shared a summary (it doesn't send anything). Choose the “since your last summary” option to include newer sessions and later corrections.
- For a shorter update, copy your **last workout**, **today's training**, or **last 2, 7, 14, 30, or 60 days**.
- **Copy message for AI** asks your AI to write the workout again in a form the app can read. Find it under **Paste didn’t work?** on Coach.
- **Shared Coach draft & toggles**: Your unsent note, date window, same-day `1–10` / `Unspecified` energy, and overrides persist across tabs. Use **What is included** to toggle sections (including opt-in **Waist / measurements** and **Coach cues**, both OFF by default), check **Preview exact text** to inspect the exact clipboard output, and tap **Clear draft** to clear only unsent fields without wiping saved equipment/profile defaults.

### FITLOG at a glance

FITLOG is the plain-text format the AI uses to hand you a workout. It's wrapped in one block:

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


This is a format example, not a personalized prescription. Change its date, load and activities before using it. The in-app **Copy message for AI** button provides the current full instructions.

Use one `REST` line per exercise or repeated-effort activity. It applies to the whole block; different rest times between individual sets are not stored separately. Put exceptions in `NOTES`. Conflicting repeated rest values are rejected rather than silently replaced.

Sled pushes, drags and carries use one `EFFORT|metres|weight|seconds` line per set. For a wheeled sled with levels, such as a Tank M4, add the level at the end: `EFFORT|16 m|38 lb||level 3`. In a workout, tap a set number and choose **Add level (Tank sled)**; the box is hidden until you do. After the last set, the app asks how hard it was for about 5 seconds; to answer later, open the activity again.

The SET reps column accepts numbers or ranges, such as `10` or `8-10`. For unilateral work, add `/side`: `SET|10/side|10 lb total|RPE 7`. Volume counts both sides, so `10/side` is 20 reps. If the target is `10/side` and you log `9`, that also means 9 per side. Per-hand loads (`40 lb each`) already count both hands and are not doubled again.

The last SET column marks the kind of set: `WARMUP`, `DROP`, `FAILURE` or `DROP FAILURE`, for example `SET|10|70 lb total||DROP FAILURE`. A drop set follows the set above it with less load, so the rest timer does not start before it. If you did not reach failure, tap the set number and turn **F** off; the coach brief then shows both the plan and what you did.

If an import fails, see [troubleshooting](#faq-and-troubleshooting).

## Features

### Training

- **Strength logging**: sets, reps, loads, RPE/RIR, warm-ups, notes, and rest timing. Tap a set’s number/W menu to **Insert set before** or **Insert set after**, including extra warm-ups between existing sets. A new set inherits the selected set’s targets and warm-up type, starts unfinished, and can be edited independently. Planned work stays separate from completed results.
- **How hard was the last set?** When your plan had an RPE or RIR, one question shows for 12 seconds after the last working set. Missed it? Open **Effort** inside the exercise. Your AI is told when an effort was not recorded, so it does not guess.
- **Not showing right?** If an exercise has the wrong boxes, tap its `⋯`, then **Not showing right?**, and pick how you log it, such as **Hold for time** or **Just tick it off**. The app remembers it. A choice that would lose something you logged is greyed out.
- **Set menu**: tap a set number for warm-up, failure or drop sets, skip, or a note. The set you are on has a small arrow beside its number.
- **Bodyweight moves** ask for reps only. To add weight, tap the set number, then **Add weight**.
- **Start line**: in **Progress → Body**, under the weight graph, pick one date to compare with. The graph then shows your starting weight and an optional goal weight, and **Overview** gets a "Since" card. Hide the card in **Modify Progress**. **Remove** never deletes a weigh-in.
- **Assisted pull-ups and dips**: tap the set number, then **Add help (machine or band)** and type how much it helps you. Help is never counted as weight lifted, and less help is a record. In FITLOG it is `40 lb assisted`.
- **Rep ladder**: tap `⋯` on an exercise, then **Rep ladder**, and choose where to start, how much to go up by and where to stop.
- **Copy sets**: an exercise you just added offers **Last time** and **Same as** the exercise above it. Tap one to fill in the sets, then change any of them.
- **Things you just tick off**: under **Add activity → Search or create your own → Create**, choose **Nothing, just tick it off**.
- **Plate visualizer**: barbell exercises calculate plate breakdown per side (e.g. `45 × 3 lb per side`). Exercises matching **Leg Press** calculate plate loading directly from total weight loaded with zero collar weight (e.g. `45 × 7 lb`, `45 × 6 + 25 lb`, or `45 × 14 lb (45 × 7 per side)`).
- **Swap an exercise**: tap the two arrows on an exercise. Pick a good swap or search for any other. Finished sets stay under the first exercise. **Undo** takes the swap back.
- **Finished by mistake**: tap **Undo and keep training** on the **Session saved** card. It goes away once you close the card, change that workout or open another one.
- **Since last time**: the **Session saved** card compares each exercise with the last time you did it, such as "+5 lb", "+2 reps" or "Same". It never lists what was less.
- **Keep for next time?**: after a workout from one of your templates, heavier or extra sets are listed under **Session saved**. Tick what you want and tap **Keep** to put it in the template. Plans from your AI chat are never asked about.
- **Pick muscles**: tap **Log something → Pick muscles**, tap the muscles on the body or their names, and tap **Start**. You get exercises you already do, with your last weights. Change anything once it is open.
- **Your year in one card**: open the calendar in **Progress**, scroll to the year map and tap **Your year in one card** to share or save the picture.
- **Your own activities**: under **Log something else**, or **Add activity** during a workout, tap **New**, type a name and choose what to write down. It gets a picture and its own button. Change or remove it under **Choose which come first**.
- **CrossFit**: choose For time, AMRAP, EMOM or Rounds, write one move on each line or paste the whole workout, then start the clock.
- **Activities and mobility**: running, rucking, swimming, cycling, rowing, walking, hiking, circuits, FORCE, soccer, grappling, yoga, water polo, and more. Mobility plans can go movement by movement. Moves show as a list; tap **Edit moves** to change them. During a workout, the play button before a move searches YouTube for how to do it.
- **Readable intervals**: semicolon-separated run instructions display as stages.
- **HYROX simulation** *(optional)*: one big clock, what to do now and what is next. **Session options** at the top holds everything else. The kilometers you run in it count in your running totals; pace leaves them out.
- **One screen for activities**: distance, time and how hard it was, for planned and unplanned work alike. **More** holds notes and heart rate. If you type only the time or only the distance, the other stays blank. Type nothing and tap **Mark activity complete** to save it as planned.
- **A photo of a workout board**: in **Import workout**, tap **Got a photo of a workout?**, send the copied request and your photo to any AI chat, then paste the answer.

### Insight

- **Lift balance**: compares recent completed bench, squat, deadlift, and overhead press results, with pull-ups shown separately. These are loose training guides, and the underlying sets and dates stay visible. Missing data does not mean a weakness.
- **Strength coverage**: shows completed lifting work over the last seven days using a charcoal-to-gold scale. Darker means less coverage; brighter gold means more. Tap a muscle for its effective sets and contributing exercises; selecting it adds an outline without changing its coverage colour. Primary muscles receive 1 credit per working set and secondary muscles 0.5. Warm-ups and cardio are excluded. This is volume coverage, not strength, recovery or effort intensity.
- **Goal progress**: goals such as "Bench 225 lb for 5", "Run 5 km under 22 minutes" or "Train 4 days a week" show your best so far and a bar (**Settings → Goals and dates**).
- **Gyms**: save the places you train, what each one has, and your own notes. Pick one on **Coach** and the summary for your AI uses its equipment and notes.
- **Tests**: something you repeat the same way, such as a 5 km run. Each test is one line with its latest result and what changed. Tap it for a small chart, every result and **Add a result** (**Settings → Goals and dates**).
- **Travel, sleep or hard work**: tell your AI about a trip, a field exercise or poor sleep under **Today → Log something else**. While it is going on, Today shows it.
- **Import template** is also under **Log something else**.
- **Choose your display**: select one of eight accents: Lime, Peach, Sky Blue, Soft Violet, Gym Red, Teal, Amber or Rose in **Settings → Colors and pictures**. **Muscle color** on the same page colors the body picture on its own: it follows your accent, or pick Gold or any other color. **Body picture** switches between the male and female figure. Pick which **Last 7 days** cards you want to see; these choices are separate from quick-log activities. In **Progress**, tap the button with the sliders at the top (**Modify Progress**) to hide or show sections such as Best lifts. Hiding a section keeps its saved data.
- **Read your progress**: **Overview** shows this week, the last 8 weeks and the last 7 days. **Lifts**, **Cardio** and **Body** hold the details, and the calendar button opens your training calendar. On **Body**, saving a weigh-in for a day that already has one replaces it, with **Undo** for 5 seconds. Faint dots are your weigh-ins and the line is your trend; tap or drag to read a day. **Month summary** puts a month on one page and can share it as a picture.
- **Personalize Today**: tap **Log something else** for a blank workout, a pasted plan or any activity. **Choose which come first** there, or pin and hide them in **Settings → Your buttons**. Hidden ones are still found by search. Select the male or female body picture in **Settings → Colors and pictures**; the choice changes the illustration only.
- **Between workouts**: with nothing planned, **Do one again** on Today starts one of your last two workouts with nothing ticked. **Last week** shows your workouts, sets and new bests until your first workout of this week. After training, Today names the muscles you worked and the ones that have had a rest.
- **Sets per muscle**: on **Progress → Lifts**, bars show your hard sets in the last 7 days. The lighter part is your weekly target; tap **Target 10–20** to change it or turn it off.
- **Your year**: open the training calendar and scroll down for a map of all your training days. Tap a month to open it.
- **How to do an exercise**: tap its picture during a workout for two or three short tips, or **Watch form on YouTube**. An exercise without a picture has the same link under its `⋯`. It needs the internet, and only the name of the move is sent.
- **After a quiet week**: seven days after your last workout, Today shows your usual activities and your last workouts, so starting again is one tap. **Again** starts the same workout with nothing ticked. The X hides the card until after your next workout.
- **Find a workout**: **History** groups workouts by week. Use the chips for Lifting, Cardio or Skipped, or the magnifier to search by workout or exercise name.
- **Share card**: turn a finished workout into a picture from **History**. **Workout** shows everything you did; Story, Square and Overlay (see-through, for a photo) show the highlights of a strength workout. **More options** hides the total volume, muscle map, top lift or date. It is drawn on your device in your accent colour.
- **Training context**: log field work, unit PT, short sleep, travel or heavy work from **Today**. It goes into the summary for your AI and never counts as a workout, volume or streak day.
- **Same exercise?** When your log has one exercise under two names, **Settings → Muscles and names** asks if they are the same. **Count as one** joins their history and records; **Keep apart** never asks again. To choose the name to keep, link other names or unlink them, open **Exercise names** on the same page.
- **Holds**: planks, wall sits and hangs are logged in seconds. Tap **Start** for a countdown that saves the time, ticks the set and starts your rest. Or type 45 and it is saved as 45 sec.
- **Weekly streak**: tap the days count at the top of Today to see your streak on a calendar. Tap **Change** beside the goal to choose how many days a week count, from 1 to 7. Five is the default. A new goal starts that week, and earlier weeks keep the goal they had. The training calendar opens from the same place, and the **?** explains the rules.
- **Freeze**: 4 full weeks earn one and you can save 2. One freeze saves one whole week that went wrong, by itself. **Freeze a week** sets one aside for this week or a later one.
- **Pause**: for rest, being sick or being away, from one date to another, in the past or ahead. It is free. The goal for that week gets smaller, never below half, and 5 or more days away means the week cannot break your streak. Workouts while away count.

### Data

- **JSON backup**: full, restorable copy of your data.
- **Drop sets and sets to failure**: included in the summary for your AI, text export, CSV and Copy as FITLOG. Your AI can plan them too.
- **CSV export**: for spreadsheets and analysis, including warm-up labels, `coach_cues`, and actual activity results (view only, not restorable).
- **Plan preview**: Tap today's card, or **Preview** under Coming up. Each exercise is one line; tap it for every set. Tap the date to move the plan. The dots hold **Copy FITLOG**, **Save as template** and **Delete**.
- **Supersets**: tap ⋯ on an exercise, then **Superset with…**, and pick any other exercise in the workout. It moves next to this one. **Add to superset…** adds a third. A linked pair (A1, A2) moves together with **Do later**, **Move up** and **Move down**. **Move down** on A1 swaps the two. The page and the rest bar show whose turn it is; a drop set follows straight on. One line above the next set says what comes next, and the last exercise shows the one rest for the whole superset, such as **60s after both**. Changing it changes it for all of them; if they differ, the longest counts.
- **FITLOG v3 export**: **Copy FITLOG** from the dots in Plan Preview and **Copy as FITLOG** from History `⋯` export full workouts with supersets, warm-ups, segments, mobility moves, efforts, and coach cues for round-trip re-import.
- **Small AI mistakes are forgiven**: `3x5` is three sets of 5, an odd word goes to the notes, A1 and A2 in front of names become a superset, and one cut-off day does not stop the rest of a week. The preview says how each was read. Unclear numbers are left out, never guessed.
- **Import safeguards**: FITLOG preview, readable validation errors and duplicate warnings with **Open existing** for matching plans or history. **Undo import** is available for the most recent saved import while it remains unstarted.

## Your data, privacy and backups

> [!IMPORTANT]
> This GitHub Pages edition stores data **locally on your device**. It does **not** sync between phones, computers, or browsers. Another device means a separate log.

**Privacy**

- Your training is never sent to an AI automatically. You decide what to copy and share.
- The website is public, but every visitor gets their own local log.
- Other projects on the same `paul-18.github.io` hostname share a browser origin. Keep their scripts trusted; a different repository path is not storage security isolation. See [hosting and storage boundaries](maintenance/HOSTING-AND-STORAGE.md).

**Backups**

- Tap **Save a backup**. On an iPhone, choose **Save to Files** in the sheet. Closing the sheet does not count as a backup.
- To build intervals yourself, tap **Log something else → Run → Intervals**, set the rounds, then **Start run**. If the run already happened, tap **I already ran this**.
- For intervals, tap **Start run**. Timed parts move on by themselves; tap **Done** after a distance. **Save run** at the end keeps it. You can also log from the list: tap any line to log something different, or **Edit intervals** to change the plan.
- The app cannot make a sound while your iPhone is locked, but the clock is right when you look again.
- To share a workout, use the share button above its arrow in History, or **Share this workout** right after finishing.
- Use **Save** at the top of **Settings** regularly and store that file somewhere you control. On an iPhone, Files or iCloud Drive works. On another phone or a computer, use that device’s files. iCloud Drive is not on every device. The file is structured workout data (JSON) the app can read back.
- To check a file without changing your log, choose **Restore a backup**, look at the preview and cancel. Damaged records are refused, not silently dropped.
- To move to another device, open Coach Loop there and choose **Restore a backup**. An empty phone just restores it. A phone with a log asks how to combine the two.
- **Combine both** joins the two logs and keeps newer changes. An older backup may therefore leave newer local goals, profile or measurements unchanged.
- **Use only the backup** makes workouts, goals, coach profile, measurements and settings match the backup. Records only on this device are removed, so save a current backup first. A workout that is still open is named before it is removed. A local recovery copy is also saved before the restore.
- Full JSON backup export and restore use the same **50 MB** limit. Larger-than-10-MB backups are supported, but allow extra time on a phone. If your log exceeds 50 MB, the app refuses to create a file labelled a restorable full backup; keep the log and request a split-backup solution rather than clearing storage.
- If the saved log cannot open, the error screen offers **individual recovery checkpoint JSON files**, plus a diagnostic bundle containing the saved raw data and all readable checkpoints. Restore an individual checkpoint on a working installation; the diagnostic bundle is not a normal backup. Keep both kinds of file private.
- Neither restore option creates ongoing sync between devices.
- Expand **Review exact changes** before restoring to inspect changed results, notes and other sections. Distinct workout IDs are preserved even if they share an old import origin. Contradictory live/deleted records are rejected; keep the original file for recovery. If combining cannot be previewed, you can still cancel or use only the backup. The app saves the exact reviewed candidate and requires a new review if your log changes meanwhile.
- Local recovery copies live on the same device, so they don't replace an external backup.
- Clearing browser site data or losing your device can erase locally stored training.
- Keep private backups **out of this public repository**.

## FAQ and troubleshooting

<details>
<summary><b>Do I need a specific AI service?</b></summary>

No. Any AI assistant that can follow the FITLOG format should work. Coach Loop copies text; it does not connect to a specific AI provider.
</details>

<details>
<summary><b>Does my data sync between my phone and laptop?</b></summary>

Not automatically. Download a JSON backup on one device and restore it on the other.
</details>

<details>
<summary><b>My workout import failed or the preview looks wrong.</b></summary>

- Make sure you copied the **whole** block, from `[FITLOG:3]` to `[/FITLOG]`.
- Ask for a fenced, copyable **text code block** with one command per actual line; use the code block’s Copy button. Visual word wrapping is not a newline. Write SET reps as `10`, `8-10` or `10/side`.
- For one workout, ask for **one** FITLOG block, with nothing inside it other than the format. Several workouts can share one box: each keeps its own `[FITLOG:3]` and `[/FITLOG]`, and labels such as (FITLOG 2) between them are fine. Up to 14 import at once.
- Use **Copy message for AI** and paste it into your chat to remind the AI of the rules.
- Review the preview before saving. Nothing is imported until you confirm.
</details>

<details>
<summary><b>It won't work offline.</b></summary>

Open the installed app while online, then check **Settings → About and updates** for **Ready to use offline**.
</details>

<details>
<summary><b>I lost my data.</b></summary>

If you have a backup file, use **Settings → Backup and restore → Restore a backup**. Choose **Combine both** to keep newer changes from each, or **Use only the backup** to replace workouts, goals, profile, measurements and settings with the backup. That removes current records absent from that backup; a recovery copy is saved first. If a workout was accidentally deleted, use **Combine both** with **Bring back things you deleted** in the restore preview. Ordinary restore preserves deletion protection. Without an external backup, data cleared from browser storage cannot be recovered, so back up regularly.
</details>

<details>
<summary><b>A restore did not bring back my old goals or profile.</b></summary>

Combine both keeps newer local changes, including your profile and goals. If you want the entire saved state from a backup, download your current log first, then choose **Use only the backup** and review what will be replaced.
</details>

<details>
<summary><b>Coach Loop says it is already open elsewhere.</b></summary>

Finish saving and close the other Coach Loop window. Only one window can edit the local log at a time; the waiting window opens automatically when the editor is released. If it instead says the editor lock stopped, use Try again. That reopens the same log and does not delete it.
</details>

<details>
<summary><b>The AI forgot my background.</b></summary>

On **Coach**, open **What is in it → See or change → All options and templates** and choose **Start a new chat**.
</details>
