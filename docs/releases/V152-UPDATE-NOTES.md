# Coach Loop v152 Update Notes

**Release:** `v152` (`00152`)

Each pillar below was shipped in its own isolated commit with `[V152-1]` / `[V152-2]` / `[V152-3]` markers so any single change can be cleanly reverted independently.

- **`[V152-1]` Today State-Machine Hierarchy (`05893e8`)**
  - **Active Workout**: Shows `{done}/{total} done` and a slim accent progress bar inside the Resume card.
  - **Scheduled Today**: Renders a dedicated `today-hero-card` above Split Rotation while keeping Split Rotation accessible below.
  - **Post-Workout Today**: Shows a compact `✓ Logged today` strip with `View` while keeping two-a-day options immediately reachable.
  - **Idle / Split-Only**: Elevates Split Rotation into the hero slot.

- **`[V152-2]` Workout Editor Breathable Set-Card Grid (`e00c828`)**
  - Styles `.set-row.compact-set-row[data-v152="set-card"]` as rounded cards with warm-up amber tints, active-next accent borders, completed tints, higher-contrast dark input pills, and unit-aware `Weight (lb/kg)` headings while keeping `W1` and target RPE/RIR inside `.set-number`.

- **`[V152-3]` Session Receipt Hero & PR Spotlight (`bc1885d`)**
  - Upgrades `SessionReceiptCard` with a `✓ Session saved` pill, prominent top-right hero stat (`Volume` / `Duration` / `Total`), and deduplicated `PR` spotlight chips (`Exercise · PR Kind`).
