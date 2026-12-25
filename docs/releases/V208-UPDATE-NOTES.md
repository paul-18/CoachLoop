# Coach Loop 2.5.3 (build v208)

Fixes from two outside bug reports. Every point was checked first.

## Backups and merging

- **Your later choice wins, setting by setting.** Merging a backup used to take one copy's whole page of settings. Just making a backup was enough to make that copy look newer.
- **Damaged backups are refused.** If a part of the file could not be read, such as the list of tests, it was restored as empty without a word. Now the app says which part is damaged and leaves your log alone.
- **Backed up means this device.** Merging a file from another phone no longer says that this phone is backed up.
- A saved gym deleted while the phone's clock was wrong no longer blocks a real change.
- Erasing keeps a recovery copy when only gyms were saved, and an empty log no longer claims that a copy was kept.

## Copy FITLOG

- The message says when heart rate, climb, pace or round length stay in the app. They are not written into the text, because there they would mean a target.
- In a plan, a skipped activity is left out and named, the same as a skipped set.
- Sets with help of an unknown amount, and parts that FITLOG cannot hold, are named too.

## Typing and pasting

- "30 sec" pasted into the time boxes is 30 seconds, not 30 minutes. A time that makes no sense, such as 1:75:00, changes nothing and says so.
- ".5 km" is half a kilometre, not 5. "1,5 km" is read too.
- "3 x (4 x 100 m with 30 s rest) with 3 min rest" puts the short rest after every repeat and the long one after every set.
- CrossFit boards such as "21-15-9 Thrusters, Pull-ups, 15 min cap" are read, and "then" parts two moves.

## Pictures

- A very long workout still makes a picture on iPhone.

## Your data

Nothing in your saved log is rewritten. Every earlier backup that could be read in full restores as before.
