/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v232";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.13.1";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v232", version: "2.13.1", text: "Thirteen small fixes for gyms, set menus, your own activities and cardio." },
  { build: "v231", version: "2.13", text: "Coach on one page: pick 7 to 60 days of history. More gym equipment and your notes." },
  { build: "v230", version: "2.12.1", text: "Six small fixes: Remove set stays in view, no white boxes, no double workout." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
