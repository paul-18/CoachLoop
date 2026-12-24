# Coach Loop v172 — streak goal, share card and theme fixes

## New
- Tap the streak at the top of Today to choose your weekly goal, from 1 to 7 training days. Five is still the default.
- A new goal starts in the current week. Earlier weeks keep the goal they had, so lowering it does not add weeks and raising it does not remove them.
- The training calendar now opens from the same pop-up. A goal you choose is included in the coach brief.

## Fixed
- The share card preview was blank until you changed an option. It now appears straight away.
- The share card uses your accent colour instead of always being lime.
- The next planned date stayed coral in every theme. It now uses your accent.
- In Sky Blue, strength and cardio had the same calendar colour. Similar clashes in Peach, Soft Violet, Amber and Rose are fixed too, including chart lines.
- The exercise drawing could cover a long "Last" result on a workout card.
- Long exercise names were cut off mid-letter.
- Some buttons had a bright white outline while others were soft. They now match.
- Exercise headings in History, and form fields on a phone held sideways, are easier to tap.
- Copy as FITLOG left out drop sets and sets to failure. They are now added as a note.
- A damaged backup now says which record is wrong in plain words.

## Data
- One new optional setting, `streakGoals`. Existing logs and older backups load unchanged.

## Tests
- Removed 15 tests that only repeated the version number. One check remains.
