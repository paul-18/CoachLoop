# Coach Loop v131

100% local-first release refining Coach Brief template workflows, mobile readability, live exercise headers, Today planned cards, and Bodyweight history management.

- **Focused Coach Brief Modes & Readable UI**:
  - Added dedicated `Plan 2–5 workouts` and `Design templates` launch buttons directly on the Coach tab alongside `Build coach brief`.
  - Streamlined **Workout templates** (`Design workout templates`) in `CoachDialog` to focus strictly on template count, split style, session length, equipment, injury/exercise constraints, focus priorities, existing saved templates, and an optional recent-history checkbox—omitting daily fatigue/readiness (`Energy`, `Sleep`, `Soreness`, `Mandatory PT`) and active/queued plan noise.
  - Raised form label, helper description, mode-picker subtitle, and preview contrast across `CoachDialog` and inputs (`globals.css`), and grouped today’s readiness fields under a disclosure in multi-day mode to declutter the modal.
- **More Exercise Name Space on iPhone (`workout-editor.tsx`, `globals.css`)**:
  - Compacted `.exercise-title-line` gap, rest badge padding, and `.exercise-header-actions` mobile button width (`34px` compact horizontal spacing while preserving `44px` touch height) so exercise titles have substantially more horizontal room.
- **Clean Planned Workout Cards on Today (`today-view.tsx`, `globals.css`)**:
  - Restructured `.plan-card` with a full-width `.plan-card-title-row` above a full-width `.plan-card-actions` bar on mobile viewports so titles, badges, and buttons align cleanly without diagonal top-left / bottom-right gaps.
- **Bodyweight History (`progress-view.tsx`, `use-progress-actions.ts`)**:
  - Added a collapsible **Bodyweight history** list inside the Progress Bodyweight card showing chronological entries, deltas between weigh-ins, one-tap **Edit** (weight, unit, and date), and **Remove** with toast **Undo** restoration.

See the [v131 changelog entry](../../CHANGELOG.md#v131--release) for full details.
