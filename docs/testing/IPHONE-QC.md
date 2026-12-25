# Coach Loop iPhone checklist

Written for **Coach Loop 2.5.3 (build 208)**. If a step no longer matches the app, check the [changelog](../../CHANGELOG.md) before you call it a bug, then update the step here.

The automated tests cover the rules and most screens. This list is for what they cannot prove: a real iPhone, its keyboard, lock screen, share sheet and Home Screen app.

- **After every release:** do parts 1 and 2.
- **After a bigger change:** add the rows in parts 3 to 5 that it touches.
- **After changing backups, storage or updates:** do parts 6 and 7 as well.

## Before you start

- [ ] In your real app, open **Settings** and tap **Save** on the backup card. Check in Files that the file is there and is not empty.
- [ ] Keep that file private. Do not put it on GitHub or in a bug report.
- [ ] Choose where to test:
  - **Your real app:** fine for parts 1 to 5. Delete the test workouts afterwards.
  - **A spare log:** needed wherever a step says **spare log only**. Use another phone, another browser, or a separate test address. A second tab at the same address is **not** a spare log.
- [ ] Do not delete the app or clear website data to fix a problem. That can erase your log.

The sample log (**Settings → About and updates → Look around with sample data**) is good for looking at screens. It cannot test saving, because its changes are thrown away and backups are off.

## 1. Right version, ready offline

- [ ] **Settings → About and updates** shows the version you expect, with its build number and a short code in brackets.
- [ ] The same page says **Ready to use offline.**
- [ ] **Settings → Backup and restore** says **Saved on this device.**
- [ ] Your workouts, goals and settings are still there after the update.

## 2. Quick check, every release

| Do this | You should see |
| --- | --- |
| Open Today, History, Coach, Progress and Settings, a few times each. | Every screen opens quickly. Nothing sticks on "Opening". |
| On Today, tap **Log something else** (or **Log something**), then **Blank workout**. Pick an exercise. | The app asks **What are you doing first?** and adds what you pick. |
| Type a weight and reps, then tick the set. | The set stays ticked and the rest timer starts. |
| Switch to another app right after typing, then come back. | Your last entry is still there. If a save fails, a clear warning stays on screen. |
| Lock the phone during a rest. Unlock before it ends, then try again and unlock after it ends. | The clock is right. If the rest is over, a message says how long ago it finished. No sound plays while the phone is locked. |
| Tap **Finish workout**, choose how hard it was, and finish. | You see **Session saved** with the right sets. The workout is in History. |
| Turn on Airplane Mode, close the app fully and open it again. Open every tab and log one set. | Everything opens and the set is saved. A small **Offline** label may show. |
| Turn Airplane Mode off. | The **Offline** label goes away by itself. |

## 3. Things only an iPhone can show

| Do this | You should see |
| --- | --- |
| Open the app from the Home Screen icon. | The bottom bar sits at the bottom with its labels whole. Nothing hides behind the clock or the Dynamic Island. |
| In a workout, type weights, reps and a long note. | The page does not zoom, the top bar does not jump, and the box you type in stays visible. |
| Search in **Add exercise** with the keyboard open. | The search box stays on screen and the best match is first. |
| Open a long plan preview and swipe to the end. Turn the phone sideways and repeat. | The list reaches its last exercise and **Start** stays reachable. |
| Tap the sun button in a workout and leave the phone alone. | The screen stays on, if iOS allows it. Low Power Mode can block this. |
| Use larger text in iOS settings, then try VoiceOver. | Names stay readable, and buttons are read out with a useful name. |
| Swipe back from a page inside Settings. | You return to the Settings list, in the same place. |
| Open the same address in two Safari tabs. | The second says **Your log is open in another window.** Close the first and the second opens, by itself or after **Try again**. |

Safari and the Home Screen app usually keep **separate** logs on an iPhone. If yours do, both can be open at once and that is not a bug. If they show the same log, the second one must show the message above.

## 4. Logging

Use this plan for the first rows. Change the date to today, copy it, then go to **Coach → Paste workout**.

```text
[FITLOG:3]
WORKOUT|iPhone check|2026-12-25

EXERCISE|Bench press
SET|10|45 lb total||WARMUP
SET|6-8|100 lb total|RPE 7
SET|6-8|100 lb total|RPE 7
REST|60

EXERCISE|Barbell row
SET|8|90 lb total|RIR 2
SET|8|90 lb total|RIR 2
REST|60
[/FITLOG]
```

### Plans and pasting

| Do this | You should see |
| --- | --- |
| Paste the plan. | **Ready to import**, with the warm-up, RPE and RIR shown. Nothing is saved yet. |
| Tap **Save for later**, then **Undo import**. | Only that plan goes away. The undo is not offered once the plan has a finished set, or after you reopen the app. |
| Save the plan, then paste it again. | A note says this exact plan was already imported and offers **Open existing**. |
| Change one `6-8` to `banana` and paste. | The preview says **Check before saving** and lists the line it skipped. It must never guess a number. The same goes for `0` and `8-6`. |
| Paste a workout in normal words. | **This is written in normal words**, with a button to copy a request for your AI chat. |
| In an empty **Import workout** window, tap **Got a photo of a workout?** Send the text and a photo to an AI chat, then paste its answer. | A workout you can check before saving. |
| On **Coach**, tap **Copy for AI** and paste into Notes. | The full summary, with your goals and recent training. |

### Strength

| Do this | You should see |
| --- | --- |
| Start the plan. Tick a `6-8` set without typing reps. | The app asks for the reps you did. |
| On Bench press, open the dots and tap **Link superset with…**. Do the warm-up, then tick sets in turn. | The warm-up comes first and does not count as a round. After each set the page moves to the partner exercise. Finished sets stay visible until an exercise is complete. |
| Add a plank and tap **Start the timer**. Stop early. | 5 seconds to get ready, then the timer. The time you really held is saved, the set is ticked and the rest starts. |
| Set a plank target of `30 sec/side` and start the timer. | It does both sides, with time to change over. |
| Add pull-ups. Tap a set number, then **Add help (machine or band)**. | A **Help** box. Help is never counted as weight lifted. |
| Tap the two arrows on an exercise and pick a swap. Then tap **Undo**. | Finished sets stay under the first exercise. Undo takes the swap back. |
| Tap **Discard**, confirm, then tap **Undo** in the message. | The workout comes back with its sets. A workout started from a plan goes back to your plans until you undo. |

### Runs, sports, CrossFit and HYROX

Start each of these from **Log something else** on Today.

| Do this | You should see |
| --- | --- |
| **Run:** type a distance and a time such as 27 min 30 sec, then save. | The pace is right and History shows your real numbers. |
| **Run → Intervals:** make the parts short, then **Start run**. Lock the phone during a timed part and come back. | Timed parts move on by themselves. A distance waits for **Done**. The clock is right after unlocking. |
| Pause, go back one part, close the run screen, then tap **Continue run**. | The run carries on where it was. Nothing is saved until you save. |
| Stop with rounds left and tap **Save what I did**. | Finished parts are kept. The rest are marked skipped, not done. |
| **CrossFit:** put `20 min AMRAP: 5 pull-ups, 10 push-ups` in the moves box and start the clock. | It becomes 20 minutes with two moves. There is a 10-second lead-in, and **1 round** adds a round. |
| **HYROX race or practice:** open a session, start the timer, tap **Done, next**, then undo. | One big clock, the current part and the next one. Undo brings the last part back. |
| **New:** type Tennis and save it as your own activity. | It gets a picture and its own button. |
| Type half an activity, then close it. | The app asks whether to keep it for later or discard it. |

## 5. History, progress and sharing

| Do this | You should see |
| --- | --- |
| Finish something different from the plan: fewer sets, or a shorter run. | History, the summary for your AI and the spreadsheet file show what you did. The plan is only ever shown as the target. |
| Do one warm-up and one working set, then open **Progress → Lifts**. | The warm-up does not count towards records, totals or the chart. |
| Log 100 kg, then change the default unit to lb and add the same exercise. | Your last result still means 100 kg. It never turns into 100 lb. |
| Open **Overview**, **Lifts**, **Cardio** and **Body**. Tap a muscle and a chart point. | Pages do not jump, and the details match what you logged. |
| On **Lifts**, tap **Change order** and drag a row. Reopen the app. | Your order is kept. |
| Add a goal such as "Bench 225 lb for 5". | It shows your best so far and a bar. Only finished workouts count. |
| Change a note in a workout from last month. | It keeps its old date and does not become your latest workout. |
| Tap the share button on a workout in History, then **Share or save image**. Save it to Photos. | A clear picture with the right numbers. Try all four shapes with lifting: Square, Workout, Story and Overlay. |
| Change the color, body picture and pinned buttons. Reopen the app. | Your choices are kept. |
| Leave Today open past midnight, then return to the app. | Today, the week row and the last 7 days move to the new day. Old workouts keep their dates. |

## 6. Backups

The first two rows are safe with your real log. The rest are for a **spare log only**, with made-up workouts.

| Do this | You should see |
| --- | --- |
| In the Home Screen app, tap **Save a backup**, then close the sheet without saving. | **No backup saved.** The date of the last backup does not change. |
| Save again and choose **Save to Files**. | **Backup saved or shared.** The file is in Files and is not empty. |
| Tap **Restore a backup** and choose that file on an empty log. | **Restore this backup?** with the number of workouts, goals and weigh-ins. Everything comes back. |
| Restore the same file again with **Combine both**. | It adds 0 workouts. Nothing is doubled. |
| Change a workout, then choose the older file. Open **Review exact changes**. | The preview names what would change before you agree. |
| Change two different settings on two devices, then combine a backup from one into the other. | Each setting keeps its later change. |
| Choose **Use only the backup**. | The log matches the file. A copy from before is under **Automatic copies**. |
| With at least two workouts in the log, delete one, then combine an older backup. Repeat with **Bring back things you deleted** on. | The first time it stays deleted. The second time it returns. |
| Tap **Erase this device’s data**. | The app warns you first. The log is then empty, and **Automatic copies** holds one copy called **Before resetting data**. That copy is only on this device, so it does not replace a backup file. |

### Files that must be refused

Make these from a made-up backup on a computer. Each one must give a clear message and leave the log unchanged.

- [ ] Cut off the end of the file.
- [ ] Set `evidenceVersion` to `999`.
- [ ] Give a bodyweight entry a negative weight.
- [ ] Replace a workout's `createdAt` with `not-a-date`.
- [ ] Replace the `benchmarks` list with the word `"broken"`.
- [ ] Use a file **over 50 MB**. It is refused before it is read.

A file between 10 and 50 MB is allowed. It shows **Reading large backup…** and can take a while on a phone.

A backup from a **newer** version is not refused. It shows a warning you must tick before you can restore.

Do not fill up your iPhone to test a full disk. Automated tests cover failed saves. If a save fails for real, save a backup straight away and leave website data alone.

## 7. Updating the app

This needs an older build already installed and a newer one just published.

- [ ] Open the older app online. When the update is found, Today shows **Update** next to the version number. You can also tap **Check updates** in **About and updates**.
- [ ] Tap **Update** on Today. It opens the page with **Restart to update**.
- [ ] Start a workout. **Restart to update** cannot be tapped while the workout is open, and logging still works.
- [ ] Finish the workout and open a second Safari tab at the same address, if you are testing in Safari. The update asks you to close the other copy, and nothing is lost.
- [ ] Close the other copy and tap **Restart to update**. The app restarts once, shows the new build and keeps your log.
- [ ] Turn on Airplane Mode and reopen the app. Every tab still opens.

If the update gets stuck, close every Coach Loop window and reopen the app. Never clear website data to fix an update.

## Reporting a problem

Write down:

- iPhone model and iOS version
- Safari tab or Home Screen app
- version and build from **About and updates**
- online or offline, and whether another Coach Loop window was open
- each tap that led to it, and the exact message you saw

A screen recording helps if it shows no private details. Do not attach your backup file.
