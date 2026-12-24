<div align="center">

# Coach Loop

**A private training log that works with any AI coach.**

Log your training. Copy a brief to your AI. Import the workout it writes.

[![Open the app](https://img.shields.io/badge/Open-Coach%20Loop-brightgreen?style=for-the-badge)](https://paul-18.github.io/CoachLoop/)

Free · No account · Works offline · Your log stays on your device

</div>

<p align="center">
  <img src="docs/screenshots/01-today.png" width="260" alt="Today screen with a scheduled workout, planned workouts and a weekly streak" />
  <img src="docs/screenshots/02-workout.png" width="260" alt="Workout screen with completed sets, plate breakdown and rest timer" />
  <img src="docs/screenshots/03-progress.png" width="260" alt="Progress screen with a muscle coverage map" />
</p>
<p align="center">
  <img src="docs/screenshots/04-coach.png" width="260" alt="Coach screen for building and copying a brief" />
  <img src="docs/screenshots/05-history.png" width="260" alt="History screen with one workout open" />
  <img src="docs/screenshots/06-share-card.png" width="260" alt="Share card preview for a completed workout" />
</p>

<p align="center"><sub>Sample data</sub></p>

## What it does

- **Logs strength, cardio, circuits, mobility and HYROX.** Sets, reps, load, RPE, warm-ups, drop sets, supersets, plate maths and rest timers.
- **Works with the AI you already use.** Coach Loop writes a brief from your goals and recent training. You paste it into ChatGPT, Claude, Gemini or another assistant, then import the workout it sends back.
- **Shows your progress.** Personal records, strength trends, muscle coverage, bodyweight, benchmarks and a training calendar.
- **Fits your week.** Choose a streak goal from 1 to 7 days, save templates, and log field work, travel or poor sleep as context for your coach.
- **Makes a share card.** Turn a strength workout into an image for a story or post.

Coach Loop has no built-in AI and never sends your training anywhere. You choose what to copy.

## Get started

1. Open **[paul-18.github.io/CoachLoop](https://paul-18.github.io/CoachLoop/)**.
2. Add your goals and coach profile in **Settings**, or explore the sample log first.
3. In **Coach**, copy your brief and paste it into your AI chat.
4. Copy the workout it returns, then use **Today → Import workout**.

You can also skip the AI and start a blank workout.

### Install on iPhone

1. Open the app in **Safari** and tap **Share**.
2. Choose **Add to Home Screen**, then **Add**.
3. Open it once from the new icon while online. **Settings → Offline files** shows when it is ready to use offline.

## Back up your log

> [!IMPORTANT]
> Your log is stored only on your device. It does not sync, and clearing browser data can erase it.

Use **Settings → Download full backup** regularly and keep the file in Files or iCloud Drive. Use **Restore backup** to move to another device. Backups contain personal training data, so do not upload them to GitHub.

## FITLOG

FITLOG is the plain-text format your AI uses to send a workout back. The app includes the full instructions in your brief.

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

The latest release on `main` is **v179**. GitHub Pages publishes from `main` after the release workflow passes.

- **A new screen for interval runs:** Tap Start run and the whole run shows as one bar: tall orange is hard, short blue is easy, and the current part is outlined. The distance or the time left is big enough to read while moving.
- **It moves on by itself:** Timed parts count down and the next one begins. A distance waits for you to tap Done, and the app measures how long it took.
- **Back, pause, and close:** Tapped too early? Back opens the last part again and its time carries on. Closing the screen or restarting the app keeps the run's clock.
- **Compare your rounds:** After the last part you see each round's time, the average and the pace. Nothing is saved until you tap Save run.
- **No runaway clocks:** A run left alone for a long time is paused instead of being counted for hours.
- **Build a run in five rows:** Warm-up, hard, easy, rounds and cool-down, each with plus and minus.
- **Calmer interval list:** The current part is no longer listed twice, and the list uses the same colors as the bar. Every editing tool is still under Edit intervals.
- **Times you can read:** A measured run shows 19:37 instead of 19.62 min.

See the [v179 release notes](docs/releases/V179-UPDATE-NOTES.md) for details.

<details>
<summary><b>For developers</b></summary>

Use Node 24 and the pinned pnpm version from `package.json`. From the repository root, run `npx --yes pnpm@11.25.0 install --frozen-lockfile`, then `npx --yes pnpm@11.25.0 exec playwright install webkit` once and `npx --yes pnpm@11.25.0 run dev` for local development. Before publishing, run `npx --yes pnpm@11.25.0 run release:check`. Local backups contain private data; keep them out of commits. The current upload procedure is [UPDATE-INSTRUCTIONS.txt](UPDATE-INSTRUCTIONS.txt); release-specific instructions are linked from [docs/README.md](docs/README.md).

For repository owners, see [upload and cleanup instructions](UPDATE-INSTRUCTIONS.txt).

[Documentation archive](docs/README.md): release notes, testing and maintenance records.

</details>

## Disclaimer

Coach Loop is a logging tool, not medical advice or a replacement for a qualified coach. AI-written workouts can be wrong, so use your judgment and ask a professional about injuries or health concerns.

No reuse license is provided. The code is public to read, but that does not grant permission to reuse or redistribute it. Created using AI.
