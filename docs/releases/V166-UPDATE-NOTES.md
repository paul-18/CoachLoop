# Coach Loop v166

iPhone polish update refining exercise illustration legibility, workout card layout, set badges, and picker keyboard ergonomics.

## What's New

### Light & Dark Exercise Icons (`Settings → Appearance & quick log`)
- **Light (new default):** Crisp black line-art SVGs on a soft light tile (`#f2f3ee`) with no CSS inversion.
- **Dark:** Classic white line-art SVGs on a dark tile (`bg-white/[0.04]`).
- Saved in `AppSettings.exerciseIconStyle` so your preference persists in IndexedDB and JSON backups.
- Missing/offline icons keep the high-contrast dark initials badge in both modes.

### Cleaner Exercise Card Thumbnail Placement
- Removed the `32 × 32 px` icon from the left of the exercise name so long names like **Barbell Bench Press** get full horizontal width.
- Moved the clickable illustration to a larger **`48 × 48 px`** thumbnail on the **right side** of the `1/3 sets · 1/1 WU` / `Last 2 sessions ▸` row.
- Tapping it still opens the enlarged `200 × 200 px` preview dialog. Activity cards keep their icon beside the activity name.

### Compact Set Badges & `Set type` Chip Row
- Set-number badges now show concise labels without the `…` icon inside the box (tap anywhere on the badge to open the set menu; `•` still marks sets with notes):
  - **Normal working set:** `1` (shows `@8` / `R2` or `PR` underneath only when present)
  - **Warm-up set:** `W1` (no `@` target)
  - **Failure set:** `F1` in amber (no `@` target)
  - **Drop set:** `D2` in sky (no `@` target; `DF3` if combined)
- Replaced the 3 separate menu items (`Mark as warm-up`, `Mark as failure set`, `Mark as drop set`) with one compact **`Set type`** chip bar (`Norm` · `W` · `F` · `D`) at the top of the set menu.

### No Auto-Open Keyboard & 1-Tap Import Paste
- Opening `Add exercise` or `Add activity` no longer auto-focuses the search input (`onOpenAutoFocus` prevented), keeping the iOS keyboard closed until you tap the search bar.
- Added a compact **Paste** button to `Import workout` (`Bring a workout in`) that reads directly from the clipboard without focusing the text area or raising the iOS keyboard, and prevented autofocus when the import dialog opens.
