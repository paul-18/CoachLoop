# Coach Loop v174 — iPhone fixes

> v174 was not published on its own. Its changes arrived in [v175](V175-UPDATE-NOTES.md), with a corrected bottom bar.

Found by running the installed app in the iPhone simulator (iPhone 16 Pro, iOS 18.1).

## Changed
- Mobility moves show as one clear list in the import preview, plan preview, workout and History. Before, long names and doses such as `1 x 30 sec/side` were cut off while training. **Edit moves** opens the fields to change, add or remove moves, and the closed card shows the list too.

## Fixed
- Activity cards keep their arrow and options buttons beside the name. v173 had pushed them onto their own line.
- iOS reports a page shorter than the screen when the app opens from the Home Screen. The tab bar was drawn about 62 points too high until the page scrolled. It now sits at the screen edge from the start.
- Rows with their own plus sign or arrow also showed the browser's ▶, which pushed some text to the middle. Only one mark is shown now.
- With the keyboard open, the workout header and rest timer slid behind the clock. They now stay below it.
- Finishing the set before a drop set left the previous rest counting down. That rest now stops.
- History counted warm-ups inside "completed sets" while the badge beside it did not. Warm-ups are now named separately.
- Save image and Share were cut off at the bottom of the share card on iPhone-sized screens.
- The record box on the finish screen no longer repeats the exercise name.
- The import window no longer shows an empty strip before a plan is pasted.

No saved data changes. Older backups open as before.
