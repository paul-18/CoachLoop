/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v237";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.15";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v237", version: "2.15", text: "Set a start line in Progress, Body, and see what changed since that day." },
  { build: "v236", version: "2.14", text: "Honest effort: your AI sees when an effort is missing, and one quick question asks." },
  { build: "v235", version: "2.13.4", text: "Undo for replaced weigh-ins, a question before a run clock stops, and ten tidy-ups." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
