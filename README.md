<div align="center">

# Coach Loop

**A private training log that works with any AI coach.**

Log your training. Copy a summary to your AI. Import the workout it writes.

[![Open the app](https://img.shields.io/badge/Open-Coach%20Loop-brightgreen?style=for-the-badge)](https://paul-18.github.io/CoachLoop/)

Free · No account · Works offline · Your log stays on your device

</div>

<p align="center">
  <img src="docs/screenshots/01-today.png" width="32%" alt="iPhone showing Today: the week, today’s planned workout and what is coming up" />
  <img src="docs/screenshots/02-workout.png" width="32%" alt="iPhone showing a workout with two sets done, plates per side and the rest timer" />
  <img src="docs/screenshots/03-best-lifts.png" width="32%" alt="iPhone showing Best lifts, each with how close it is to the best ever" />
</p>
<p align="center">
  <img src="docs/screenshots/04-coach.png" width="32%" alt="iPhone showing Coach, which copies a summary for your AI chat" />
  <img src="docs/screenshots/05-muscles.png" width="32%" alt="iPhone showing a muscle map of the last 7 days" />
  <img src="docs/screenshots/06-share-card.png" width="32%" alt="iPhone showing a finished workout as one picture to share" />
</p>

<p align="center"><sub>Sample data</sub></p>

## What it does

- **Logs strength, cardio, intervals, CrossFit, mobility and HYROX.** Sets, reps, load, RPE, warm-ups, drop sets, supersets, assisted pull-ups, timed holds, plate maths and rest timers.
- **Works with the AI you already use.** Coach Loop writes a summary from your goals and recent training. You paste it into ChatGPT, Claude, Gemini or another assistant, then import the workout it sends back.
- **Shows your progress.** Best lifts, strength trends, a muscle map, bodyweight, tests, goals and a training calendar.
- **Fits your week.** Choose a streak goal from 1 to 7 days, save templates, and log field work, travel or poor sleep as context for your coach.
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

The latest release on `main` is **v224**. GitHub Pages publishes from `main` after the release workflow passes.

- **Today:** the "Remove starter plan" card goes away once you have trained and no starter workout is left.
- **Year map:** on January 1 it opens on your last year of training, not on an empty new year.
- **Easier to read:** the small "Completed" label in an opened activity in History is brighter.
- **A fuller Today:** between workouts, **Do one again** starts one of your last two with one tap, and **Last week** shows what you did until you train this week. After training, Today shows the muscles you worked and what has had a rest.
- **A calmer Today:** with a plan for today, the log button is right below it, a long list of plans shows two and **Show more**, and templates stay closed.
- **Says why:** next to **+5 lb** you read "You got every rep last time", and a record says what it is for, such as "Heaviest Back Squat".
- **Progress:** sets per muscle with a weekly target you can change, and a map of all training days in the year under the calendar.
- **How to:** tap the picture of an exercise for two or three short tips.

See the [v224 release notes](docs/releases/V224-UPDATE-NOTES.md) and the [v223 notes](docs/releases/V223-UPDATE-NOTES.md) for details.

<details>
<summary><b>For developers</b></summary>

Use Node 24 and the pinned pnpm version from `package.json`. From the repository root, run `npx --yes pnpm@11.25.0 install --frozen-lockfile`, then `npx --yes pnpm@11.25.0 exec playwright install webkit` once and `npx --yes pnpm@11.25.0 run dev` for local development. Before publishing, run `npx --yes pnpm@11.25.0 run release:check`. Local backups contain private data; keep them out of commits. The current upload procedure is [UPDATE-INSTRUCTIONS.txt](UPDATE-INSTRUCTIONS.txt); release-specific instructions are linked from [docs/README.md](docs/README.md).

For repository owners, see [upload and cleanup instructions](UPDATE-INSTRUCTIONS.txt).

[Documentation archive](docs/README.md): release notes, testing and maintenance records.

</details>

## Disclaimer

Coach Loop is a logging tool, not medical advice or a replacement for a qualified coach. AI-written workouts can be wrong, so use your judgment and ask a professional about injuries or health concerns.

No reuse license is provided. The code is public to read, but that does not grant permission to reuse or redistribute it. Created using AI.
