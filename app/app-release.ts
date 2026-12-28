/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v225";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.10";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v225", version: "2.10", text: "See what went up since last time, your year in one card, and a workout by muscle." },
  { build: "v224", version: "2.9.1", text: "The year map opens on your last year of training, and an old card leaves Today." },
  { build: "v223", version: "2.9", text: "A fuller Today, last week’s result, muscle targets, a year map and how-to lines." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
