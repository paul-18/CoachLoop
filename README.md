<div align="center">

# 🔁 Coach Loop

**A local-first training log with a copy-and-paste bridge to the AI coach of your choice.**

Plan it. Log it. Review it. Hand it to your AI. Bring the next workout back.

[![Open the app](https://img.shields.io/badge/Open-Coach%20Loop-brightgreen?style=for-the-badge)](https://paul-18.github.io/CoachLoop/)

![PWA](https://img.shields.io/badge/PWA-installable-blue)
![Offline](https://img.shields.io/badge/works-offline-success)
![Local-first](https://img.shields.io/badge/data-stays%20on%20your%20device-informational)
![No account](https://img.shields.io/badge/accounts-none-lightgrey)
![No built-in AI](https://img.shields.io/badge/AI-bring%20your%20own-orange)

</div>


---

## Table of contents

- [What is Coach Loop?](#what-is-coach-loop)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Install on iPhone](#install-on-iphone)
- [First-time setup](#first-time-setup)
- [The coaching loop](#the-coaching-loop)
- [Features](#features)
- [App sections](#app-sections)
- [Your data, privacy and backups](#your-data-privacy-and-backups)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [Updates](#updates)
- [Contributing](#contributing)
- [Disclaimer](#disclaimer)
- [Credits](#credits)

---

## What is Coach Loop?

Coach Loop is a training log for people who lift, run, ruck, and do everything in between. It keeps your goals and history in one place, turns them into a **coach brief** you paste into an AI chat, and lets you import the workout the AI writes back.

It covers strength workouts, cardio, sports, conditioning, and mobility.

### Bring your own AI

- Chat with your AI **outside** Coach Loop, in its own app or website.
- The buttons say **your AI chat**. The workflow is plain copied text. Any assistant that can follow the **FITLOG** format should work.
- Coach Loop has **no built-in AI chat, no API connection, and no account**. Any subscription belongs to the AI service you choose.

### At a glance

| | |
| --- | --- |
| 📱 **Platform** | Web app / installable PWA (no App Store) |
| 💾 **Storage** | On your device (no automatic sync) |
| 🔌 **Offline** | Yes, once offline files are ready |
| 🤖 **AI** | Your choice, via copy and paste |
| 💸 **Cost** | Free (your AI service may charge) |

---

## Screenshots

Captured on iPhone 17 (`402×874`) from Coach Loop **`v153`** (Peach accent theme).

<p align="center">
  <img src="docs/screenshots/01-today.png" width="165" alt="Today — Streak pill, weekly glance, and split rotation" />
  <img src="docs/screenshots/02-strength-editor.png" width="165" alt="Strength Editor — 145 lb per-side plates, set cards, and rest timer" />
  <img src="docs/screenshots/03-progress-weekly.png" width="165" alt="Progress Weekly — Strength, Runs, Circuits, and HYROX" />
  <img src="docs/screenshots/04-progress-coverage.png" width="165" alt="Progress Strength — Multi-tier muscle coverage map" />
  <img src="docs/screenshots/05-coach.png" width="165" alt="Coach — Quick note, 1–10 energy controls, section toggles & Preview exact text" />
  <img src="docs/screenshots/06-hyrox.png" width="165" alt="HYROX — Live segment timer and PB split delta" />
  <img src="docs/screenshots/07-history.png" width="165" alt="History — PR badges and direct export" />
</p>

1. **Today** — Streak pill, weekly glance &amp; split rotation
2. **Strength Editor** — `145 lb` per-side plate breakdown, breathable set cards &amp; active rest timer
3. **Progress (Weekly)** — Strength, Runs, Circuits &amp; HYROX cards
4. **Progress (Strength)** — Multi-tier muscle coverage heat map
5. **Coach** — Quick note, `1–10` + `Unspecified` energy grid, `Included in brief` toggles &amp; `Preview exact text`
6. **HYROX** — Live segment timer &amp; PB split delta
7. **History** — PR badges &amp; direct export

---

## Quick start

1. **Open** the app: **[paul-18.github.io/CoachLoop](https://paul-18.github.io/CoachLoop/)**
2. **Set up** your coach profile and ranked goals ([details](#first-time-setup)).
3. Go to **Coach → Build coach brief → Start a new chat → Copy full context**.
4. **Paste** the brief into your AI and ask for your next workout as a single `[FITLOG:3] ... [/FITLOG]` block.
5. **Import** the block in **Today → Import workout**, review the preview, and train.

You can start with an empty log. Tell the AI what you know about your training and let history build over time.

---

## Install on iPhone

Installing as a Home Screen app gives you an icon, full-screen use, and offline support.

1. Open the [live app](https://paul-18.github.io/CoachLoop/) in **Safari** (not the GitHub repository page).
2. Tap **Share**. Depending on your layout, it may be inside the page menu.
3. Choose **Add to Home Screen**. If it is missing, look under **Edit Actions** in the Share menu.
4. Leave **Open as Web App** enabled if shown, then tap **Add**.
5. Launch Coach Loop from the new icon **while online**.
6. Check **Settings → On this device → Offline files** for **Ready for offline use** before relying on it without a connection.

> [!NOTE]
> Offline covers logging. Your AI conversation still needs whatever connection your AI service requires.

[Apple's Home Screen guide](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios)


---

## First-time setup

### 1. Write your coach profile

**Settings → Coach profile.** Tap **Insert starter guidance** for a template, then edit it. Good things to include:

- Training background and activities you enjoy
- Long-term goals (stronger, bigger, faster, more endurance)
- Usual schedule, equipment, and time limits
- Limitations and lasting preferences (short warm-ups, preferred session length)
- How you want to be coached: explanations, progression style, workout format

> [!TIP]
> Keep **lasting** context here. Put **today's** sleep, soreness, energy, and schedule in the coach brief instead.

> [!WARNING]
> Only include details you're comfortable sending to your chosen AI.

### 2. Rank your goals

**Settings → Training goals.** Add specific goals, delete ones that don't apply, and use the arrows to order them. **Your most important goal goes first.**

Example order: strength → muscle growth → running endurance. Tell your AI to respect the ranking when goals compete for time or recovery.

Need ideas? Expand **Example goals** to try a consistency, strength, or cardio draft. Edit it for your own baseline and schedule, then tap **Save**. Cancel adds nothing; examples never replace your existing goals.

On first launch, choose **Explore a sample log**, **Preview one workout**, or **Set up my log**. Explore opens an isolated demo whose edits are discarded when you exit or refresh. Preview shows one plan; it is not saved unless you choose to add it. Set up offers example goals or a blank log. The guided steps then walk through profile → ranked goals → AI brief → FITLOG import → logged results and Finish workout. They disappear after your first completed workout. You can also use Blank workout or Quick log without an AI.

On **Coach**, tap **Your priorities** to expand your full ranked goals. Keep it collapsed when you want a simpler screen. Profile and goal editors support multiline text with Save and Cancel.

### 3. Set workout defaults

**Settings → Workout defaults:** pounds or kilograms, usual rest time, bar weight.

Already have a backup? Restore it with **Settings → Restore backup**.

### 4. Start your first AI chat

1. **Coach → Build coach brief**
2. Choose **Start a new chat** (includes your full profile and goals).
3. Add today's energy, sleep, soreness, restrictions, and upcoming activity. Use **Optional request details** for available time, equipment, and what you want planned.
4. Tap **Copy full context**.
5. Paste it into a new conversation in your AI of choice.
6. Discuss your goals, then ask for your next workout as **one** `[FITLOG:3] ... [/FITLOG]` block, following the instructions in the brief.

---

## The coaching loop

Ask your AI → import the plan → log what you actually do → review → send your next brief.

| Step | What you do |
| --- | --- |
| **1.&nbsp;Ask** | Send your coach brief to the AI and discuss the next session. |
| **2.&nbsp;Import** | Copy the AI's **complete** FITLOG block. In **Coach → Paste or save workout** or **Today → Import workout**, paste it and check the preview before starting or saving. |
| **3.&nbsp;Train** | Log actual reps, loads, effort, and activity results. Mark work complete as you go. If you change the plan, log what you really did. |
| **4.&nbsp;Review** | Check **History** and **Progress**. Download a backup regularly. |
| **5.&nbsp;Continue** | In **Coach → Build coach brief**, choose **Continue existing chat**, copy the recent update, and paste it into the *same* conversation. Choose **Start a new chat** whenever the AI needs the full background again. |

### Brief shortcuts

- **Mark sent** records that you shared a brief (it doesn't send anything). Choose the “since last brief” option to include newer sessions and later corrections.
- For a shorter update, copy your **last workout**, **today's training**, or **last 2, 7, 14, 30, or 60 days**.
- **Copy format** shares only the FITLOG instructions.
- **Shared Coach draft & toggles**: Your unsent note, date window, same-day `1–10` / `Unspecified` energy, and overrides persist across tabs and brief modes. Use **Included in brief** to toggle sections (including opt-in **Waist / measurements** and **Coach cues**, both OFF by default), check **Preview exact text** to inspect the exact clipboard output, and tap **Clear draft** to clear only unsent fields without wiping saved equipment/profile defaults.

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


This is a format example, not a personalized prescription. Change its date, load and activities before using it. The in-app **Copy format** button provides the current full instructions.

Use one `REST` line per exercise or repeated-effort activity. It applies to the whole block; different rest times between individual sets are not stored separately. Put exceptions in `NOTES`. Conflicting repeated rest values are rejected rather than silently replaced.

The SET reps column accepts only numbers or ranges, such as `10` or `8-10`. For unilateral work, use `SET|10|10 lb total|RPE 7` and put “Perform 10 reps per side” in the exercise NOTES. Do not write `10 each side` or `10/side` in the reps column. Log reps per side consistently; the app does not automatically double them when calculating volume.

If an import fails, see [troubleshooting](#faq-and-troubleshooting).

---

## Features

### Training

- **Strength logging**: sets, reps, loads, RPE/RIR, warm-ups, notes, and rest timing. Tap a set’s number/W menu to **Insert set before** or **Insert set after**, including extra warm-ups between existing sets. A new set inherits the selected set’s targets and warm-up type, starts unfinished, and can be edited independently. Planned work stays separate from completed results.
- **Plate visualizer**: barbell exercises calculate plate breakdown per side (e.g. `45 × 3 lb per side`). Exercises matching **Leg Press** calculate plate loading directly from total weight loaded with zero collar weight (e.g. `45 × 7 lb`, `45 × 6 + 25 lb`, or `45 × 14 lb (45 × 7 per side)`).
- **Activities and mobility**: running, rucking, swimming, cycling, rowing, walking, hiking, circuits, FORCE, soccer, grappling, yoga, water polo, and more. Mobility plans can go movement by movement.
- **Readable intervals**: semicolon-separated run instructions display as stages.
- **HYROX simulation** *(optional)*: run-and-station timer with division selection.

### Insight

- **Lift balance**: compares recent completed bench, squat, deadlift, and overhead press results, with pull-ups shown separately. These are loose training guides, and the underlying sets and dates stay visible. Missing data does not mean a weakness.
- **Strength coverage**: shows completed lifting work over the last seven days using a charcoal-to-gold scale. Darker means less coverage; brighter gold means more. Tap a muscle for its effective sets and contributing exercises; selecting it adds an outline without changing its coverage colour. Primary muscles receive 1 credit per working set and secondary muscles 0.5. Warm-ups and cardio are excluded. This is volume coverage, not strength, recovery or effort intensity.
- **Benchmarks**: pin repeatable tests, record dated attempts and protocols, and set optional re-test intervals (**Settings → Pinned benchmarks**).
- **Choose your display**: select one of eight accents: Lime, Peach, Sky Blue, Soft Violet, Gym Red, Teal, Amber or Rose in **Settings → Appearance & quick log**. Pick which **Last 7 days** cards you want to see; these choices are separate from quick-log activities. At the bottom of **Progress**, tap **Modify Progress** to hide or show sections such as Lift balance. Hiding a section keeps its saved data.
- **Personalize Today**: choose and reorder quick-log activities in Settings → Appearance & quick log. Select the male or corrected female strength-coverage diagram there; the choice changes the illustration only.
- **Weekly streak**: five distinct completed training days in a Monday–Sunday week qualify. Tap the streak to open the training calendar.

### Data

- **JSON backup**: full, restorable copy of your data.
- **CSV export**: for spreadsheets and analysis, including warm-up labels, `coach_cues`, and actual activity results (view only, not restorable).
- **FITLOG v3 export**: **Copy FITLOG** from Plan Preview and **Copy as FITLOG** from History `⋯` export full workouts with supersets, warm-ups, segments, mobility moves, efforts, and coach cues for round-trip re-import.
- **Import safeguards**: FITLOG preview, readable validation errors and duplicate warnings with **Open existing** for matching plans or history. **Undo import** is available for the most recent saved import while it remains unstarted.

---

## App sections

| Section | Use it to |
| --- | --- |
| **Today** | Start or resume a workout, preview saved plans, import a session, quick-log an activity, see upcoming events and your weekly streak. |
| **History** | Review past sessions and results. Edit a workout, including its date. |
| **Progress** | Explore exercise trends, records, bodyweight, recent activity, the training calendar, strength coverage, and Lift balance. |
| **Coach** | Expand your ranked goals, build context for an external AI chat, copy recent training or FITLOG instructions, and bring a workout plan back in. |
| **Settings** | Edit profile, ranked goals, units, and defaults. Manage benchmarks, muscle mappings, backups, exports, and offline status. |


---

## Your data, privacy and backups

> [!IMPORTANT]
> This GitHub Pages edition stores data **locally on your device**. It does **not** sync between phones, computers, or browsers. Another device means a separate log.

**Privacy**

- Your training is never sent to an AI automatically. You decide what to copy and share.
- The website is public, but every visitor gets their own local log.
- Other projects on the same `paul-18.github.io` hostname share a browser origin. Keep their scripts trusted; a different repository path is not storage security isolation. See [hosting and storage boundaries](docs/maintenance/HOSTING-AND-STORAGE.md).

**Backups**

- Use **Settings → Download full backup** regularly and store that file somewhere you control. On an iPhone, Files or iCloud Drive works. On another phone or a computer, use that device’s files. iCloud Drive is not on every device. The file is structured workout data (JSON) the app can read back.
- Choose **Verify saved backup** to inspect the JSON saved in Files without restoring or changing your log. It reports compatibility, counts, dates and supported legacy migration notices; it does not confirm latest-export matching. Malformed measurement records are rejected instead of being silently discarded or assigned a different unit.
- To move to another device, open Coach Loop there and choose **Restore backup**, then review the preview.
- **Merge** combines records and keeps newer revisions. An older backup may therefore leave newer local goals, profile or measurements unchanged.
- **Complete restore** makes workouts, goals, coach profile, measurements and settings match the backup. Current-only records are removed, so download a current backup first. A local recovery copy is also saved before the restore.
- Full JSON backup export and restore use the same **50 MB** limit. Larger-than-10-MB backups are supported, but allow extra time on a phone. If your log exceeds 50 MB, the app refuses to create a file labelled a restorable full backup; keep the log and request a split-backup solution rather than clearing storage.
- If the saved log cannot open, the error screen offers **individual recovery checkpoint JSON files**, plus a diagnostic bundle containing the saved raw data and all readable checkpoints. Restore an individual checkpoint on a working installation; the diagnostic bundle is not a normal backup. Keep both kinds of file private.
- Neither restore option creates ongoing sync between devices.
- Expand **Review exact changes** before restoring to inspect changed results, notes and other sections. Distinct workout IDs are preserved even if they share an old import origin. Contradictory live/deleted records are rejected; keep the original file for recovery. A failed merge preview leaves Cancel and Complete restore available. The app saves the exact reviewed candidate and requires a new review if your log changes meanwhile.
- Local recovery copies live on the same device, so they don't replace an external backup.
- Clearing browser site data or losing your device can erase locally stored training.
- Keep private backups **out of this public repository**.

---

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

- Make sure you copied the **whole** block, from `[FITLOG:1]` to `[/FITLOG]`.
- Ask for a fenced, copyable **text code block** with one command per actual line; use the code block’s Copy button. Visual word wrapping is not a newline. Keep SET reps numeric (`10` or `8-10`); put “per side” in NOTES.
- Ask the AI for **one** FITLOG block, with nothing inside it other than the format.
- Use **Copy format** and paste it into your chat to remind the AI of the rules.
- Review the preview before saving. Nothing is imported until you confirm.
</details>

<details>
<summary><b>It won't work offline.</b></summary>

Open the installed app while online, then check **Settings → On this device → Offline files** for **Ready for offline use**.
</details>

<details>
<summary><b>I lost my data.</b></summary>

If you have a backup file, use **Settings → Restore backup**. Choose **Merge** to combine records and keep newer changes, or **Complete restore** to replace workouts, goals, profile, measurements and settings with the backup. Complete restore removes current records absent from that backup; a recovery copy is saved first. If a workout was accidentally deleted, use **Merge** with **Recover deleted records with new IDs** in the restore preview. Ordinary restore preserves deletion protection. Without an external backup, data cleared from browser storage cannot be recovered, so back up regularly.
</details>

<details>
<summary><b>A restore did not bring back my old goals or profile.</b></summary>

Merge keeps newer local revisions, including your profile and goals. If you want the entire saved state from a backup, download your current log first, then choose **Complete restore** and review what will be replaced.
</details>

<details>
<summary><b>Coach Loop says it is already open elsewhere.</b></summary>

Finish saving and close the other Coach Loop window. Only one window can edit the local log at a time; the waiting window opens automatically when the editor is released. If it instead says the editor lock stopped, use Try again. That reopens the same log and does not delete it.
</details>

<details>
<summary><b>The AI forgot my background.</b></summary>

Start a new chat with **Start a new chat → Copy full context**.
</details>

---

## Updates

The latest release on `main` is **v162**. GitHub Pages publishes from `main` after the release workflow passes. See the [v162 release notes](docs/releases/V162-UPDATE-NOTES.md) and the [changelog](CHANGELOG.md) for the release history.

- **v162**: iPhone 17 live-walkthrough polish — centered top toast pill, Strength Coverage `var(--lime)` accent + single `All muscles & how sets count` drawer, compact `SavedPlanPreview` action row, `Start workout` hero CTA + near-term event short dates + dismissible `Last imported plan` bar, wider Mobility drill column (without Contact AutoFill), 1-line exercise progress + `Last:` pill, `eff` abbreviation, and side-by-side `Effort` / `Note` footer (`app/views/progress-view.tsx`, `app/views/today-view.tsx`, `app/views/workout-editor.tsx`, `app/globals.css`). See [v162 update notes](docs/releases/V162-UPDATE-NOTES.md).

- **v161**: Today Snapshot (Option C: Bodyweight + Event glance tiles, `Recent session` card, unified `1/5 goal` copy, quiet empty Templates button), top-center single-pill toasts (`visibleToasts={1}`) + remaining `toast.dismiss` cleanup (`D4`), mid-workout offline indicator (`D1`), 2-col deduplicated `QuickActivityReview` (`D2`, `P4`), and `WorkoutEditor` compact header / inline `Last: … ▸` pill / Circuit `Back to simple` toggle (`D3`, `P1`, `P2`). See [v161 update notes](docs/releases/V161-UPDATE-NOTES.md).

- **v160**: Sleek single-row Coach quick-energy slider (no `Unspecified` clutter) and iPhone 17 standalone workout header safe-area gap fix. See [v160 update notes](docs/releases/V160-UPDATE-NOTES.md).

- **v159**: Regression fixes & cleanup — `Review` header title clearance, `z-index: 100` bottom toasts with modal clearance, synchronous `quickLogActivityId` handoff, `QuickActivityReview` `catch` UI & mobile `Back`, quick-pick chip touch/filter fixes, Circuit `"Station"` & `hasIntervalsVisible` parity, `CoachView` free-text energy safety & `44px` slider targets, `cloud-sync` legacy benchmark preservation, `exerciseComparisons` per-workout deduplication, and dead-code/docs cleanup. See [v159 update notes](docs/releases/V159-UPDATE-NOTES.md).

- **v158**: Hardening, live PWA bug fixes & mobile UX — fixed `QuickActivityReview` header overlap on mobile, shortened `"Review workout"` to `"Review"`, compact single-row Coach energy slider, fixed stale editor closures/mixed-unit labels/insert-set toast/Circuit labels & duplicate bars, added `Undo` + debounce feedback in HYROX controls, bottom-anchored toasts above nav, `402px` width + `>= 44px` touch targets, and fixed domain/persistence edge cases (`compliance-summary`, `coach-draft` `includeFitlogRules`, `fitlog` modified repeats, `exerciseComparisons` bodyweight+added, `migrateAcceptedEvidence`, benchmark tombstones, `portableBackup`). See [v158 update notes](docs/releases/V158-UPDATE-NOTES.md).

- **v157**: `QuickActivityReview` `.workout-main`/`.in-demo` header clearance + `1–10` effort & empty-save validation + direct `onFinish`; Today `This week (Mon–Sun)` 7-day pill card moved below Quick log without `Last: <activity>`; `"Include FITLOG format rules"` toggle exposed across `new`/`continue`/`templates` modes; `exerciseComparisons` separating `Previous` from `Latest` and `Best`. See [v157 update notes](docs/releases/V157-UPDATE-NOTES.md).

- **v156**: Phase 3 UX & Build Verification — dedicated 1-tap `QuickActivityReview` for simple quick-log sports (`Save run`/`Save soccer` + `"Open full editor"`), `WeeklyComparisonCard` (Mon–Sun vs. prior week), `Exercise comparison` (Previous / Best / Trend with strict load-family separation), neutral History compliance & two-a-day badges, toggleable compact `Continue` Coach briefs (`Include FITLOG format rules`), automated `dist/assets/` code-split assertions in `scripts/check-pwa.mjs`, and Today's Mon–Sun 7-dot strip. See [v156 update notes](docs/releases/V156-UPDATE-NOTES.md).

- **v155**: Today & Progress polish — removed visible streak-rule caption from Today, restored horizontal swipe scrolling on mobile Quick-log pills, and simplified `Last 7 days` labels. See [v155 update notes](docs/releases/V155-UPDATE-NOTES.md).

- **v154**: 3-Audit Master Hardening & Gym Ergonomics — **Phase 1 (Steps 1–19)** fixes Progress Calendar default, CoachDialog section toggles, `futureSchedule` gating, 3-state Coach readiness/draft expiry/cleanup, quick-copy `lastCoachBriefAt` + `since` sync, multi-day profile copy, hybrid `SessionReceiptCard`, deterministic `latestCompletedWorkout`, local-day backup reminder, item-level cardio restore-merge, warm-up done/total counts, honest FITLOG v3 actuals, 3 Weekly empty states + no-distance runs, and live `OfflineStatusPill`; **Phase 2 (Steps 20–29)** adds superset auto-rest deferral + next-set weight/reps preview, compact active superset layout, reachable `>=44px` Bodyweight Undo toast, blank add-exercise everywhere, `All sports` quick-log + `Show HYROX simulation on Today` toggle, `>=44px` touch targets + landscape compaction, `This week (Mon–Sun)` vs `Last 7 days (rolling)` + `Run` naming, Today hierarchy, `Training constraints` Settings home, and trimmed `FirstSteps` onboarding. See [v154 update notes](docs/releases/V154-UPDATE-NOTES.md).

- **v153**: Architecture & PWA polish — `[V153-1]` code-split `WorkoutEditor` (`152 KB`) & `HyroxWorkout` (`103 KB`) out of the cold-boot bundle (`index` JS `483 KB → 302 KB`, `vendor-ui` `134 KB → 62 KB`), `[V153-2]` 7 deterministic dark-mode iOS `apple-touch-startup-image` splash screens (`E-F10`), and `[V153-3]` removed all 11 legacy root `app/` re-export shims. See [v153 update notes](docs/releases/V153-UPDATE-NOTES.md).

- **v152**: Modular UX redesigns — `[V152-1]` Today state-machine hierarchy (`05893e8`: live active progress bar, Scheduled Today hero card, post-workout Logged Today strip), `[V152-2]` breathable Workout Editor set-card grid (`e00c828`: rounded set cards, unit-aware Weight heading, warm-up/next/complete card states), and `[V152-3]` Session Receipt hero & PR spotlight chips (`bc1885d`). See [v152 update notes](docs/releases/V152-UPDATE-NOTES.md).

- **v151**: Coach `Preview exact text` vertical-only scroll fix (wrapped unbroken lines with `overflow-x-hidden` & `touch-pan-y`) + **`M22` Coach-cue export & FITLOG v3 serializer** (`workoutToFitlogV3`, opt-in `Coach cues` toggle in Coach brief, `coach_cues` CSV column, **Copy FITLOG** in Plan Preview, and **Copy as FITLOG** in History). See [v151 update notes](docs/releases/V151-UPDATE-NOTES.md).

- **v150**: Bug-and-trust hardening release — `FIX-01` bodyweight Undo guard, `A-CAR-1` per-activity cardio restore-merge, `A-S-1` HYROX weekly card toggle, `UX-06` backup freshness on edited sessions, `FIX-05` History-synced Session Receipt, `FIX-03`/`FIX-04`/`FIX-08`/`FIX-09`, `UX-04` Demo weighted loadType, `UX-05` blank & rep-range explicit-reps rules, warm-up/label clarity, Coach tab (`FIX-02`, `UX-01` Unspecified 1–10 energy, `UX-02` shared draft, `UX-03` section toggles & exact preview), single primary Today `Start` CTA, future/overdue date transitions, iOS input scroll-jump fix, and `44px` touch / `874×402` landscape clearance (`M22` deferred). See [v150 update notes](docs/releases/V150-UPDATE-NOTES.md).

- **v149**: Combined `v148` audit fixes — `SessionReceiptCard` working-set filter, cardio-only/HYROX tiles, auto-title & top scroll on finish; timezone-safe `bodyweightTrendSeries` epoch tie-breaking; `public/404.html` SPA redirect, `pageshow` share-target resume & `[FITLOG]` pre-check in `launchQueue`; compact `402px` Coach note placeholder; backfilled `CHANGELOG.md` and `V144-UPDATE-NOTES.md`. See [v149 update notes](docs/releases/V149-UPDATE-NOTES.md).

- **v148**: Deep bug-hunt release fixing HYROX live PB pacing delta + 250ms timer gating + opaque footer, `RestTimer` progress reset on shorter timers, `SessionReceiptCard` Demo/delete/reset isolation, `PlateKeypadSheet` Settings bar-weight & below-bar handling, `useLocalEditorLease` silent foreground reacquire on `pagehide` return, Calendar sub-tab jump/Modify Progress sync, `CoachView` `emphasis` note & Demo isolation, FITLOG v2/v3 trailing `[FITLOG:3]` prose handling, calendar-accurate `bodyweightTrendSeries` 7-day delta, consistent Waist `cm`/`in` units, wall-clock `IntervalCountdownButton`, Demo bodyweight nudge isolation, `resetAll` rest-key cleanup, and memoized History PR badges. See [v148 update notes](docs/releases/V148-UPDATE-NOTES.md).

- **v147**: Fixed Coach tab Energy `7/8/9` & `7d/14d` pill overlap (scoped `.coach-action-row > button`), upgraded Coach brief actions to a 3-tile icon strip (`Full brief`, `Multi-day`, `Templates`), replaced the raw streak emoji with a vector `<Flame />` icon shown only at `>=1` week + added a `"This week"` glance strip on Today, and fixed `PlateKeypadSheet` horizontal overflow/scrollability on `390–402px` mobile. See [v147 update notes](docs/releases/V147-UPDATE-NOTES.md).

- **v146**: Mobile UX polish from live `v145` testing — uniform Quick Log pills, compact `🔥 Xw · Y/5d` streak pill in Today’s header, floating 4-corner-rounded mobile dialogs, cleaner Rest Timer (removed `−15s`/`+30s`), removed Gym Focus Mode, live per-side plate breakdown inside Plate Keypad, auto-open & top-placed Calendar under the Calendar sub-tab, prominent 7-day smoothed Bodyweight number, and a compact Coach tab with a quick note input, single-row Energy/Window pills, and 3-column brief actions. See [v146 update notes](docs/releases/V146-UPDATE-NOTES.md).

- **v145**: UX & UI redesign across Today, Strength Editor, Bottom Sheets, Progress (`All | Weekly | Strength | Body | Calendar` sub-tabs + 7-day EMA bodyweight trend), Intervals/HYROX (single footer, 250ms tick, PB split delta, interval countdowns), History (auto-titles, PR badges, direct Export), Settings (segmented pills), plus modular wildcards (`GymFocusView`, quick Coach brief, `PlateKeypadSheet`, `SessionReceiptCard`). See [v145 update notes](docs/releases/V145-UPDATE-NOTES.md).
- **v144**: Full audit hardening across concurrent benchmark/alias merges, deleted attempt recovery, subpath IndexedDB scoping, weekly card preferences, and `efforts` sanitization. See [v144 update notes](docs/releases/V144-UPDATE-NOTES.md).

- **v143**: Buffered `EffortInput` in `WorkoutEditor` so editing RPE/RIR on a completed set keeps the set complete through transient keystrokes and normalizes/reverts on blur. See [v143 update notes](docs/releases/V143-UPDATE-NOTES.md).
- **v142**: 5-track `v141` audit fixes across persistence/backups/locks/PWA, domain/FITLOG interchange, Demo Undo isolation, editor Undo/effort guards, Today bodyweight nudge, sticky modal footers on `402×874`, `useLocalDay()` freshness, and mobile CSS. See [v142 update notes](docs/releases/V142-UPDATE-NOTES.md).
- **v141**: Pass 2 code audit & live `402×874` PWA QA polish: unstacked Finish → `"Save as template"` and Settings → `"Edit training goals"` (`P-5`) modals, mixed-block `GroupedActivityStepper` Move up/down + ungrouped Duplicate 100-cap/Undo, `CoachDialog` Demo/reset draft isolation & template prompt cleanup, Calendar pink event labels & `minmax(0, 1fr)` wrapping, `SavedPlanPreview` title `×` clearance, and Settings/Swap text polish. See [v141 update notes](docs/releases/V141-UPDATE-NOTES.md).

- **v140**: Muse exhaustive audit, Paul requests (`P-4` Save template confirmation, `P-5` direct Edit goals, `P-6` Calendar events & travel/training phases), & PWA polish: fixes `/CoachLoop/` subpath IndexedDB scope (`G-BUG-01`), `pendingUpdatesRef` replay on commit error (`H-1`), `normalizeLoadedState` dedupe/repair (`H-M-4`), `substitutedForId` swap matching (`B-F-1`), `AMRAP`/`EMOM`/`for time` interval rejection (`BUG-03`), Coach export running/walking & effort gates (`BUG-02`, `H-M-1`), all-skipped workout finish (`F-F-2`), grouped `Move up`/`Move down` (`N-5`) & kind chips (`C-m-24`), and `manifest.webmanifest` `share_target`/`file_handlers` + `e2e/v140-offline-and-overflow.spec.ts`. See [v140 update notes](docs/releases/V140-UPDATE-NOTES.md).

- **v139**: Pass 2 exhaustive audit & live `402×874` polish release: fixes Custom activity `Efforts` -> `Single`/`Intervals` chip lock-in, bulk interval/round `preserveUneditedDualMetrics`, segment/round removal Undo metric restoration, History empty-edit snapshot guard across all exits, `A -> B -> A` swap reversion deduplication, Progress `localStorage` isolation on Exit Demo, Best lifts 2-decimal weight rounding, Finish `WorkoutDateDialog` focus handoff, opaque top Sonner toast surface, and `playwright.config.ts` `webkit-iphone17` CI wiring for `v138-iphone17-deep.spec.ts`. See [v139 update notes](docs/releases/V139-UPDATE-NOTES.md).

- **v138**: Pass 1 exhaustive code audit & live `402×874` iPhone 17 PWA overhaul: fixes unplanned HYROX/FITLOG Discard, swapped superset pairing & weighted-dip load retention, empty History edit snapshot restore, `skipped: false` activity completion + Skipped restore badge, mutually exclusive Custom `Single`/`Intervals`/`Efforts` chips, Circuit & Interval stepper/dual-metric/delta-undo/pluralization polish, `−15s` rest timer, `lb ↔ kg` 2-decimal rounding, `EFFORT`-only FITLOG v3 (Example 6), full Demo Mode data overhaul & interactive unlock, actionable Training Calendar (`+ Log workout` / `+ Log bodyweight` / Planned markers / Today jump), Waist edit-date deduplication, `0px` iPhone 17 overflow across every view, and `rAF`-debounced `ResizeObserver`s. See [v138 update notes](docs/releases/V138-UPDATE-NOTES.md).

- **v137**: Loop 2 edge-case polish: preserves logged reps when saving weighted blank manual sets as templates (`C-4`), handles chained `A -> B -> C` swaps and duplicate exercise names via ID-keyed `swappedOriginalExerciseMap` (`P-3`), fixes `N-2` completion/addition Undo closures + History openness badges, and preserves `roundsDone` / clears `completedAsPlanned` in `sanitizeActivityForTypeChange` (`N-1`). See [v137 update notes](docs/releases/V137-UPDATE-NOTES.md).

- **v136**: Loop 1 stabilization & live QA polish: restored keep-number unit-label relabel (`#3`), excluded swapped-out originals from `skipped` summaries (`P-3`), fixed `N-2` completion/duration sync on post-completion interval adds, fixed `N-5` contiguous group move/duplicate/append ordering, preserved partial segmented duration & cleared `intervals` on category changes (`N-1`), offset top toasts below sticky/fixed headers, fixed `"More details"` grid placement, unclipped `"No previous result"` wrapping, and positional duplicate-name / blank-workout alignment in `templateWorkoutDraft` (`C-4`). See [v136 update notes](docs/releases/V136-UPDATE-NOTES.md).

- **v135**: Implements the combined v134 audit & user refinements: `N-1` Progress category sanitization, HYROX discard reset, compact Mobility rows (`P-2`), removed `Fill remaining` (`P-1`), demoted Finish template action (`P-3`), M27 template prescription fidelity (`C-4`), visible Back button labels (`C-1`), Coach Templates 14-day log (`C-2`), completed-activity interval preservation & legacy migration coverage (`N-2`–`N-5`), History active-edit guard & tab highlight (`C-3`/`C-5`/`L-m6`), FITLOG `WARM-UP`/`MOVE`/`INTERVALS` fixes, trailing-cue interval tolerance, bounded text schemas, and queued persistence updates. See [v135 update notes](docs/releases/V135-UPDATE-NOTES.md).
- **v134**: Loop 2 final polish release fixing History segmented run `"Walking only"` empty summary rows, contiguous-group reordering (`moveUngroupedSegmentAcrossBlocks`), completed-segment `Plan` target edits, `GroupedActivityStepper` (`swim`/`circuit`) actuals/`rest`/`Plan ready` parity, and single-chevron `NativeSelect` styling. See [v134 update notes](docs/releases/V134-UPDATE-NOTES.md).
- **v133**: Loop 1 stabilization release fixing template/draft origin cleanup, `circuit`/`force` sanitization, `IntervalTimeInput` & repeat-pattern editing, plain-text interval parsing (`4 × (3 min run, 1 min walk)`, `4:30/km` pace, `5 km / 30 min`, mid-string AMRAP), slate walk-recovery rails, `+{step}` bodyweight safety, Coach dialog tab persistence, Bike `speedKmh` History/CSV/export coverage, 2-row non-overlapping `Templates` cards at `390px`, Calendar `View session` spacing, and sticky Finish modal controls. See [v133 update notes](docs/releases/V133-UPDATE-NOTES.md).
- **v132**: Complete QoL overhaul (`#1`–`#25`), 6 correctness fixes (`F-1`–`F-6`), and Merged Interval Redesign (`§§3.1–3.8`): auto-preview FITLOG import, unified **Best lifts** (`42d`/`All` + `× BW`), inline `Templates` split controls, remembered Coach setup + auto-mark-sent, 15-type `Add activity` picker, `Fill remaining`/`+{step}` sets + `+30s` rest, Bike `Speed (km/h)`, editable Mobility moves, clickable calendar sessions -> History, and full phase-colored / repeat-group Interval stepper (`docs/releases/V132-UPDATE-NOTES.md` indexes every change by number). See [v132 update notes](docs/releases/V132-UPDATE-NOTES.md).
- **v131**: Direct `Plan 2–5 workouts` & `Design templates` Coach buttons with a dedicated distraction-free template prompt (omits daily fatigue/readiness unless opted in) and higher-contrast form text; right-shifted exercise header controls for wider exercise titles on iPhone; clean stacked mobile `.plan-card` rows on Today; and **Bodyweight history** on Progress with weigh-in deltas, Edit, and Remove + Undo. See [v131 update notes](docs/releases/V131-UPDATE-NOTES.md).
- **v130**: iPhone 17 UI polish (compact planned cards, stacked Next-up split card, icon-only editor back arrow, readable workout header title, unclipped notes/Finish effort modal); multi-workout (`2–5`) and reusable template request modes in **Build coach brief**; and comprehensive fixes for Swap (`B1`/`B2` same-equipment load carryover vs. cleared barbell/dumbbell swaps & preserved superset pairing), FITLOG progression diff & batch recovery (`B3` inline date checks, per-block recovery, symmetric ±20% warnings, acknowledgment gate), Progress muscle mapping overrides, rest-timer dismissal on final completion, synchronous Radix dialog unmounts, and durable backup snooze. See [v130 update notes](docs/releases/V130-UPDATE-NOTES.md).
- **v129**: Reusable template split rotation with automatic advancement & Next-up card on Today; 3-mode FITLOG import (`Single workout`, `Week / multi-day`, `Save as template`) with per-lift progression diffs & jump warnings; one-tap busy-gym exercise swap preserving sets and flagging temporary swaps in Coach briefs; separated session `coachNotes` vs. athlete notes; inline one-tap muscle mapping chips on Progress; final-set rest suppression + muted screen-flash/vibration cue; and a quiet 14-day backup reminder on Today. See [v129 update notes](docs/releases/V129-UPDATE-NOTES.md).
- **v128**: Lazy-loaded muscle map + inline launch skeleton for faster iPhone cold resume; fixed clipped Workout Preview footer, synchronous HYROX/FITLOG modal closes, 44 px `×` close targets, date-picker Escape guard, dead 3-col `.activity-basics`, 44 px disclosure summaries, and AA destructive menu text; wired browser Back + History scroll restoration, persistent rest-timer mute, visible Back labels, `Build coach brief` at 0 goals, plan delete confirmation, and History delete Undo; filtered nested tombstones before compaction, added `exerciseAliases` LWW merge, refreshed recurring conflicts, and hardened restore/finish guards; excluded rest-only/warmup-only finishes, added HYROX CSV & weekly card isolation, partial FITLOG recovery preview, fault-specific fix hints, 15-type session deduplication, and `5/5` streak cap. See [v128 update notes](docs/releases/V128-UPDATE-NOTES.md).
- **v127**: Security upgrade (`zod` 4.6.7) and validation bounds; deterministic PWA precache & ES module Web Worker build; offline `/index.html`, SW update/wake-lock/audio chime, and BroadcastChannel editor-lock fixes; browser Back closing open editors and Today -> Training Calendar navigation; quota-recovery snapshot pruning and sync/backup merge hardening; Unicode exercise keys, Rep PR accuracy, plural muscle coverage, and FITLOG v3 `SUPERSET` support; Demo 390px overflow, WebKit native `<select>`, accessibility, WorkoutEditor mute/perf, and contrast fixes. See [v127 update notes](docs/releases/V127-UPDATE-NOTES.md).
- **v126**: Date-picker day taps no longer dismiss dialogs; segmented-run totals agree across views; FITLOG MODE extras warn instead of rejecting the block; editor back button reads "Back to History"; empty workouts cannot be finished and duplicate exercise names warn; toasts sit below top bars; large backups parse in a worker; manual reps capped at 5,000; coach brief is as-of its `today` date throughout. See [v126 update notes](docs/releases/V126-UPDATE-NOTES.md).
- **v124**: Durable workout discard cleanup; deterministic SHA-256 service-worker cache naming; benchmark attempt ordering; CSP, social metadata and robots fixes; centered rest-timer geometry and chime; dialog opacity and Progress subtitle fixes; iPhone 17 WebKit and import-dismiss regression coverage. See [v124 changelog](CHANGELOG.md#v124--published).
- **v123**: Sync timestamp and queued-write retention fixes; History editor cleanup; service-worker update timeout recovery; iOS wake-lock, storage, local-day and rest-timer resume fixes; active-workout navigation and offline/cache hardening. See [v123 changelog](CHANGELOG.md#v123--published).
- **v122**: Live Personal Record (`PR`) detection and celebration badges across the Workout Editor, Finish Workout dialog, and History; reusable **Saved templates** library on Today (`Save as template` from History, Plan Preview, or Workout Editor); Superset / Paired Exercise grouping (`A1` / `A2`) with round-alternating rest targets; warm-up (`W1`) vs. working set numbering in Coach exports and backup diffs; segment & circuit round completeness in `.txt` and CSV exports; optional **Lock to portrait orientation** setting, raster PNG manifest screenshots, `launch_handler`, and semantic `<main>`/`<nav>` landmarks. See [v122 update notes](docs/releases/V122-UPDATE-NOTES.md).
- **v121**: Prominent Session effort card at the top of the Finish Workout dialog with one-tap RPE chips (`6`–`10`) and immediate persistence across `Keep training`; sleek dialog `X` close button with invisible touch padding; consistent working-set numbering after warm-ups across History, Finish review, and CSV export; independent multi-activity card open state; effort rest-timer ID tracking; `substituteExercise` RPE/RIR preservation; `repeatWorkoutDraft` / `replanWorkoutDraft` prescription retention and tombstone cleanup; explicit Settings "Check updates" status confirmation, Today update badge, iOS Safari `.mobile-nav` & predictive-keyboard fixes, skip link, manifest shortcuts/screenshots, and bundle splitting. See [v121 update notes](docs/releases/V121-UPDATE-NOTES.md).
- **v120**: Fixed iOS Safari / Home Screen PWA native date-field overflow with a WebKit appearance reset, native date picker retained, date-value height and internal padding normalization, and CSS regression tests. See [v120 update notes](docs/releases/V120-UPDATE-NOTES.md).
- **v119**: Synchronized skipped-set count and qualifier on both exercise card and header (lockstep active denominator and skipped badges); segment-free circuit guidance copy (`X rounds logged · Tap Done / Mark complete when finished`) and singular/plural round grammar fix; clean rounding of fractional minutes and distances preventing raw IEEE-754 decimals; honest Progress display omitting `0 km` on unrecorded distances; README FITLOG:3 sample syntax alignment and automated parser test; primary tab navigation hardening when switching tabs with an open workout from empty and populated states. See [v119 update notes](docs/releases/V119-UPDATE-NOTES.md). Post-release maintenance also removes automatic next-set keyboard focus and constrains date inputs to their containers; the release identifier remains v119.
- **v118**: Live counter honesty and undo/skip synchronization (clears "All work complete" and cancels rest timer when sets are marked incomplete; reconciled header and card skipped-set denominators; direct single-tap unskip action); domain aggregation completeness (flags missing effort measurements rather than reporting partial totals; unmeasured circuits display "time not recorded" instead of "0 min"); realistic upper bounds across schema and FITLOG parser (5,000 load/reps/bodyweight, 1,000 km distance, 10,080 min duration); blank workout title auto-sync on keystroke and blur; compact rest timer bar on mobile viewports; FITLOG v3 safe example alignment and truncated block diagnostic error; quick-log Mobility activity; swim interval quick-add; dialog overlay contrast and date dialog z-index hardening. See [v118 update notes](docs/releases/V118-UPDATE-NOTES.md).
- **v117**: Balanced History export date input layout (block labels, 2-column mobile grid, left-aligned date text); streamlined single "Load a safe example" action featuring Bench Press, Leg Press (with compact plate disc visualizer), and an interval run without segment repeats; subdued active interval action button (`.stepper-done-current`) font weight. See [v117 update notes](docs/releases/V117-UPDATE-NOTES.md).
- **v116**: Rest interval popout positioning & containment (spans inside card header without leftward offset); restored dialog backdrop gutters (`max-width: calc(100vw - 28px)`); three-dots menu edge alignment; Coach dialog Close button clearance and relocated clear button; compact Leg Press plate visualizer. See [v116 update notes](docs/releases/V116-UPDATE-NOTES.md).
- **v115**: Dedicated plate breakdown for Leg Press directly from total weight (`45 × 7 lb`, `45 × 6 + 25 lb`); aligned Import preview cards; expanded Coach history ranges (2, 7, 14, 30, 60 days); iOS horizontal viewport containment on History export; compact Coach Brief Builder dialog. See [v115 update notes](docs/releases/V115-UPDATE-NOTES.md).
- **v114**: iPhone 17 PWA & Dynamic Island clearance (59px top safe area); touch ergonomics (44px touch targets); station surface luminance shifts. See [v114 update notes](docs/releases/V114-UPDATE-NOTES.md).
- **v113**: Clean repeat group headings; circuit AMRAP & rounds steppers; compact side-by-side activity basic inputs. See [v113 update notes](docs/releases/V113-UPDATE-NOTES.md).
- **v112**: Coach FITLOG format disclosure fix; card visual surface consistency; separate round station rows. See [v112 update notes](docs/releases/V112-UPDATE-NOTES.md).
- **v111**: Plain-language interval/round/set sweep; quick-add stepper rows; circuit rounds counter. See [v111 update notes](docs/releases/V111-UPDATE-NOTES.md).

For future ZIP updates, upload the ZIP directly into Codespace beside package.json, rather than committing it through GitHub. Follow [the reusable upload procedure](UPDATE-INSTRUCTIONS.txt) and the package's exact baseline, file list and deletions. Existing historical ZIPs are not removed from Git history by deleting today's file.

Earlier release details are in [CHANGELOG.md](CHANGELOG.md) and the [release archive](docs/README.md).

After saving a JSON file in Files, use **Verify saved backup** to inspect compatibility, counts and dates without restoring it. A readable, compatible file is not proof it matches your latest export or every recorded value is correct. Keep it privately and test restoration on a disposable profile for a full recovery check.

The workout header shows Saving, Saved or Not saved. Finish, history-edit confirmation, saved/imported plans and new-workout opening wait for the local transaction before reporting success. If a final save fails, the editable workout or import preview is retained. Routine input edits still save automatically. A saved transaction protects against ordinary write failure; it cannot prevent browser-storage eviction, so external backups remain important.

Changing a completed set to invalid actual reps or effort makes it an incomplete draft. Correct it and mark it complete again. Actual reps require a positive whole count; actual RPE is 1–10 and RIR is 0–10, using one effort scale at a time. Existing ambiguous legacy results are preserved and flagged for review. Empty sessions and warm-up-only lifting do not count as training days; completed child efforts still count when their parent activity is unfinished. Empty saved sessions remain in History and backups.

To check a release locally, install WebKit once with `pnpm exec playwright install webkit`, then run `pnpm release:check`. This runs typecheck, lint, unit/DOM tests, build, PWA checks and an iPhone-sized WebKit tab-navigation/layout smoke check, then writes a report under `.release-checks/`. GitHub Actions installs WebKit and uses the same release gate. The WebKit smoke is not a physical iPhone, Safari share-sheet, VoiceOver, or Home Screen PWA certification; follow the device QC above.

Open the app online periodically. Updates are checked on return to the foreground, or open **Settings → On this device → Check updates**.

When **Restart to update** appears, finish any active workout, close the editor and wait for **Saved on this device**. Tap it for one intentional restart. Another open Coach Loop window must be closed first. The app does not automatically restart during a workout.

If a requested activation takes longer than the waiting screen allows, the request remains pending. On return, the app checks for that exact worker and saves again before restarting. An active workout, open editor, focused input or failed save defers it. **Restart to update** remains available in Settings for retry. There is no automatic update restart without an earlier deliberate request.

The first upgrade from an older edition can still require closing all Safari and Home Screen windows, then reopening online, because that old edition lacks this button. Closing all windows remains a fallback if activation fails. Never clear website data to update: that deletes the local log.

Keep a current backup before moving to a different app address. The app release is shown in Settings. v86 clarifies numeric-only FITLOG reps and per-side instructions in both new-chat briefs and continuing-chat reminders. It does not change the parser, stored workouts or volume calculations. v85 improves unfinished-workout recovery, checkpoint downloads, release-verified offline cache repair and header sizing on rotation. Coverage totals and explanations use the same aliases and refresh with the local day. v84 added eight accent themes and compact exercise trend labels; v83 introduced the gold coverage scale and extra portrait workout-header clearance. Long chart labels are shortened visually, while the exercise history dialog preserves their full names.

For a release, check both a fresh install and an update from the previous version, with synthetic data first. Pull requests now run non-deploying checks; publishing from main still runs typecheck, lint, tests, build and PWA checks. See [v85 release notes](docs/releases/V85-UPDATE-NOTES.md) and [iPhone QC](docs/releases/V85-IPHONE-QC.md). Do not use your live log for destructive failure testing.

### Developer setup

Use Node 24 and the pinned pnpm version from `package.json`. From the repository root, run `npx --yes pnpm@11.25.0 install --frozen-lockfile`, then `npx --yes pnpm@11.25.0 exec playwright install webkit` once and `npx --yes pnpm@11.25.0 run dev` for local development. Before publishing, run `npx --yes pnpm@11.25.0 run release:check`. Local backups contain private data; keep them out of commits. The current upload procedure is [UPDATE-INSTRUCTIONS.txt](UPDATE-INSTRUCTIONS.txt); release-specific instructions are linked from [docs/README.md](docs/README.md).

For repository owners, see [upload and cleanup instructions](UPDATE-INSTRUCTIONS.txt).

---

## Contributing

Bug reports and ideas are welcome. Please [open an issue](../../issues) and include your device, browser or OS version, and steps to reproduce. Do **not** attach personal backups or training data.


---

## Disclaimer

Coach Loop is a logging tool and a way to move text between you and an AI. It is not medical advice, a physical therapist, or a replacement for a qualified coach. AI-generated workouts can be wrong, so use your judgment, scale to how you feel, and talk to a professional about injuries or health concerns.

## License

No reuse license is currently provided. The repository is public to read; public visibility alone does not grant permission to reuse or redistribute the code. A license can be added once the owner chooses the intended terms.

---

## Credits


*Created using AI.*


[Documentation archive](docs/README.md): release notes, version-specific QC checklists, general iPhone testing and maintenance records.
