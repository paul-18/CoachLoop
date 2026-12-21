# Coach Loop v165 — Release Notes

Coach Loop `v165` introduces the **115-Exercise SVG Art Pack**, a **slidable mobile bottom-sheet exercise/activity picker**, **live card thumbnails**, **backup-safe custom exercises**, and **Failure (`F`) & Drop (`D`) set tracking**.

## Exercise SVG Pack & Runtime Caching
- **115 unique faceless line-art SVGs (`public/assets/exercises/`):** Loaded lazily on demand with `64 × 64 px` picker thumbnails, `object-fit: contain`, dark-mode `filter: invert(1)` rendering, and automatic initials-badge `onError` fallbacks.
- **Lean Service Worker (`sw.js`):** Excluded the 115 SVGs and `exercises.json` from initial install precaching and added a versioned Cache-First runtime cache (`exercise-art-v2`) with clean `503` offline misses so uncached icons fall back to initials badges cleanly.
- **Attribution:** Preserved Open-Exercise-Art CC BY-SA 4.0 attribution in `docs/EXERCISE-ART-LICENSE.txt` and `public/assets/exercises/LICENSE-AND-ATTRIBUTION.txt`.

## Slidable Mobile Picker & Custom Exercises
- **Unified bottom-sheet picker:** Both `Add exercise` (opens on `Recent`) and `Add activity` (opens on `Activity`) launch the new picker with a `16px` sticky search bar (filtering canonical names + aliases) and horizontally slidable category pills (`Recent` · `All` · `Chest` · `Back` · `Shoulders` · `Arms` · `Legs` · `Core` · `FORCE & Power` · `Activity` · `+ Custom`).
- **Fast 1-tap add & multi-select:** Tap any row to add immediately, or check multiple items to queue with a sticky `Add N items` bar.
- **`+ Custom` exercises:** Create custom movements inline with Name, Category, Tracking Type, and optional library SVG icon — persisted in IndexedDB and JSON backups (`TrainingState.customExercises`).
- **Live card thumbnails & tap-to-enlarge:** Matched exercises/activities show a compact `32 × 32 px` thumbnail beside the title that opens a `200 × 200 px` preview dialog when tapped.

## Failure (`F`) & Drop (`D`) Set Tracking
- **Set options:** Mark any working set as a **Failure set (`F`)** and/or **Drop set (`D`)** from the set `⋯` menu.
- **Coaching & History:** Marked sets display `F` / `D` badges in both the live workout editor and History, clear `completedAsPlanned` when deviating from planned RIR/RPE targets, and export `(to failure)` / `(drop set)` context to AI Coach briefs.
