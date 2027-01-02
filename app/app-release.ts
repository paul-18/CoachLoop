/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v250";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.21.1";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");

/** The last three updates in one short line each, newest first, for Settings > About and updates. A new version adds its line on top and drops the oldest; a release that keeps its version number shares that line. */
export const WHATS_NEW: ReadonlyArray<{ build: string; version: string; text: string }> = [
  { build: "v250", version: "2.21.1", text: "Streak fixes: tapping Save twice is safe, and a used-up freeze no longer shows." },
  { build: "v249", version: "2.21", text: "Tap the flame: freezes and pauses for your streak, on a calendar." },
  { build: "v248", version: "2.20", text: "Not showing right? Pick how you log any exercise. Holds get a timer." },
];
export const RELEASES_URL = "https://github.com/paul-18/CoachLoop/releases";
