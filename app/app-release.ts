/** The build number. It only ever goes up: updates and backups compare it. */
export const APP_RELEASE = "v211";
/** The full number, for release notes and Settings > About and updates. */
export const APP_VERSION = "2.5.6";
/** The short number shown everywhere else: 2.5, not 2.5.6. */
export const APP_VERSION_SHORT = APP_VERSION.split(".").slice(0, 2).join(".");
