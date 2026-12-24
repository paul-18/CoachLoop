# Coach Loop v171 — share card and training context

## Share card
- Completed workouts with strength sets have a **Share card** button in History. Cardio-only sessions do not.
- The card shows the workout name, total volume, working sets, exercises, a muscle map, and the top lift or a new PR. It never shows duration.
- Three formats: Story (1080×1920), Square (1080×1080), and Overlay, a transparent image to place over a photo.
- Volume, muscle map, top lift, session RPE, and date and badge can each be turned on or off. Session RPE starts off.
- The image is drawn on the device and works offline. Nothing leaves the device until you share it. **Save image** downloads the PNG.

## Training context
- **Log context** on Today records field exercises, unit PT, limited sleep, travel, heavy work or adverse conditions, with dates, optional hours and a note.
- Entries that overlap the Coach Brief period are added under "Additional physical workload — not workouts".
- Context never counts as a workout, set, volume, distance or streak day.
- Entries can be edited and removed, with Undo. They are included in backups, and a removed entry stays removed after a merge.

## Data
- One new optional field, `trainingContext`. Existing data and older backups load unchanged.
