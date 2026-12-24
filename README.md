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

The latest release on `main` is **v181**. GitHub Pages publishes from `main` after the release workflow passes.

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

See the [v181 release notes](docs/releases/V181-UPDATE-NOTES.md) for details.

<details>
<summary><b>For developers</b></summary>

Use Node 24 and the pinned pnpm version from `package.json`. From the repository root, run `npx --yes pnpm@11.25.0 install --frozen-lockfile`, then `npx --yes pnpm@11.25.0 exec playwright install webkit` once and `npx --yes pnpm@11.25.0 run dev` for local development. Before publishing, run `npx --yes pnpm@11.25.0 run release:check`. Local backups contain private data; keep them out of commits. The current upload procedure is [UPDATE-INSTRUCTIONS.txt](UPDATE-INSTRUCTIONS.txt); release-specific instructions are linked from [docs/README.md](docs/README.md).

For repository owners, see [upload and cleanup instructions](UPDATE-INSTRUCTIONS.txt).

[Documentation archive](docs/README.md): release notes, testing and maintenance records.

</details>

## Disclaimer

Coach Loop is a logging tool, not medical advice or a replacement for a qualified coach. AI-written workouts can be wrong, so use your judgment and ask a professional about injuries or health concerns.

No reuse license is provided. The code is public to read, but that does not grant permission to reuse or redistribute it. Created using AI.
