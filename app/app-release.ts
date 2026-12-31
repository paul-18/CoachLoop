/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v247";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.19.1";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v247", version: "2.19.1", text: "Pasted plans read right more often, and HYROX Undo at the end keeps the clock going." },
  { build: "v246", version: "2.19", text: "Watch how a move is done: play button on mobility, YouTube under exercise pictures." },
  { build: "v245", version: "2.18.2", text: "Swap an exercise mid-superset and the next set and rest stay right." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
