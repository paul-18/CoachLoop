/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v245";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.18.2";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v245", version: "2.18.2", text: "Swap an exercise mid-superset and the next set and rest stay right." },
  { build: "v244", version: "2.18.1", text: "Repeat a workout with a swapped exercise and its superset stays side by side." },
  { build: "v243", version: "2.18", text: "Superset with any exercise in your workout: pick it, and it moves next to this one." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
