# Coach Loop v159 Release Notes

**Release:** `v159`

## Regression Fixes & Cleanup
- **Header & Dialog Toast Layering**: Adjusted `Review` header CTA padding so `.workout-header-title` keeps generous room (`>= 130px`) on all mobile viewports; raised bottom `<Toaster>` above dialog backdrops (`z-index: 100`) while dropping to the bottom edge (`12px`) when a modal is open so action buttons stay unobstructed.
- **Quick-Log Mount & Error Handling**: Passed `quickLogActivityId` synchronously inside `startWorkout` so `QuickActivityReview` mounts directly without flashing the full editor; added `catch` error handling in `QuickActivityReview`, replaced nested `<main>` with `<div>`, and abbreviated mobile `Back` labels.
- **Quick-Pick Chips & Circuit Polish**: Excluded `"New exercise"` from quick-pick suggestions, restricted chips to blank/new exercises, added `onPointerDown` + `onNameBlur` support for iOS Safari, applied `"Station"` fallback labels across all `GroupedActivityStepper` circuit rows, and prevented duplicate `.routine-rounds-bar` when a parseable plan exists.
- **Coach Slider, Benchmarks & Comparisons**: Guarded `CoachView` energy slider against free-text `CoachDialog` values (`NaN` / `"7/10/10"`) with `44px` touch targets and `aria-valuetext`; narrowed `cloud-sync.ts` legacy benchmark tombstone checks so unrelated results on other dates are preserved; aggregated duplicate exercise blocks within the same workout in `exerciseComparisons`.
- **Repo & Docs Cleanup**: Removed dead top-toast `ResizeObserver` CSS variable plumbing, updated stale `UPDATE-INSTRUCTIONS.txt` and `README.md` Coach screenshot captions, corrected `v158` HYROX notes, and deleted stale local branches.
