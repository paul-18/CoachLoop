/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v230";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.12.1";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v230", version: "2.12.1", text: "Six small fixes: Remove set stays in view, no white boxes, no double workout." },
  { build: "v229", version: "2.12", text: "A dumbbell opens the app, and heavier sets can be kept in your template." },
  { build: "v228", version: "2.11", text: "One history per exercise, more pictures, and every workout you did today." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
