# Coach Loop v191

## What changed

- The plan preview scrolls to its last exercise again. In v190 the list was squashed into the window and its end was cut off, so a swipe moved the whole preview instead of the list.
- The title and Start stay in place while the list moves. With the phone sideways, the whole preview scrolls and Start stays at the bottom.
- A long session cue now scrolls with the exercises.

## Your data

Nothing about your saved log changes. Earlier backups still restore.

## How it was checked

A new browser test scrolls a nine-exercise plan, opens the last exercise and scrolls to its final line, at three screen sizes. It fails on v190.
