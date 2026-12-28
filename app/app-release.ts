/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v221";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.8";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v221", version: "2.8", text: "A friendly card on Today after a quiet week, and messages now show at the bottom." },
  { build: "v220", version: "2.7.2", text: "Many small fixes: typing sideways, going back to your plan, kg weights and pasted plans." },
  { build: "v219", version: "2.7.1", text: "The CrossFit clock is big and centered, and the share card is tidier." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
