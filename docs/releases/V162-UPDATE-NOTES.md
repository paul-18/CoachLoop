# Coach Loop v162 Release Notes

**Release:** `v162`

## iPhone 17 Polish from Live Walkthrough
- **Centered Top Toast Pill (`app/globals.css`)**: Centered `[data-sonner-toaster][data-y-position="top"]` under the Dynamic Island (`left: 50%; transform: translateX(-50%)`).
- **Strength Coverage Theme Color & Single Drawer (`app/views/progress-view.tsx`, `app/globals.css`)**: Switched `.coverage-detail > strong` from hardcoded `#b7d987` to `var(--lime)`, collapsed `View all muscle totals` and `How exercises are matched` into one quiet `All muscles & how sets count` drawer, and omitted `"Where ... credit came from"` when a muscle has 0 sets.
- **Compact Plan Preview Footer (`app/views/today-view.tsx`, `app/globals.css`)**: Placed `Start workout` on top with `Copy`, `Template`, and `Delete` side-by-side in `.plan-preview-secondary-row` (removing the redundant bottom `Close` button), doubling preview scroll space.
- **Today Cleanup (`app/views/today-view.tsx`, `app/views/reliability-bar.tsx`)**: Shortened the scheduled hero button to `Start workout`, omitted the year on upcoming event dates within 6 months (`Jan 18 target`), and added a dismiss `×` button to the `Last imported plan` bar.
- **Workout Editor & Mobility Polish (`app/views/workout-editor.tsx`, `app/globals.css`)**: Widened the mobility drill column (`1.75fr / 0.75fr`), prevented iOS Contact AutoFill (`aria-label="Mobility drill …"`, `autoComplete="off"`), abbreviated `efforts` → `eff` and card badges (`0/3 sets · 0/1 WU`) so `Last: … ▸` fits on 1 line, and placed `Effort · optional` + `Add your note` side-by-side.
