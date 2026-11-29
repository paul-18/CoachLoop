# Coach Loop v127 Update Notes

## Summary

Release **v127** addresses every confirmed issue from the v126 codebase, live PWA, and repository audits across dependency security, PWA & offline service-worker reliability, persistence/sync hardening, domain & FITLOG accuracy, workout editor ergonomics, accessibility, and mobile Safari/WebKit layout.

## Changes

- **Security & validation bounds**: Upgraded `zod` to `4.6.7` (`pnpm audit --prod` reports 0 vulnerabilities), added bounded collection limits and iterative deep-freeze protection against deeply nested payloads, capped waist (`<= 500 cm`) and load increments (`<= 1,000`), and rejected conflicting `completed && skipped` activities.
- **PWA, Web Workers & offline behavior**: Sorted build precache lists deterministically, excluded `sw.js`, `robots.txt`, and `index.html` static hijacking for offline navigation, configured ES module Web Workers, preserved post-activation update intent when `controller` is already updated, hardened offline-ready polling and slow-network install checks, clamped local-day timers, bounded rapid wake-lock retry loops, and added an optional rest-timer sound preference with quick mute control.
- **Navigation, locks & dialogs**: Wired browser Back (`popstate`) to close open workout/History editors cleanly and Today streak navigation to open Training Calendar directly; added `BroadcastChannel` coordination and retries to the local editor lock; fixed WebKit native date-picker dismissal & overlay stacking (`z-[60]`).
- **Storage, backups & sync**: Added automatic routine-snapshot pruning and retry on `QuotaExceededError`, surfaced local save error messages, prevented stale queued saves on rollback/reset, switched dotted release comparison to numeric tuples (`v127.10 > v127.2`), filtered workouts against full tombstone sets prior to compaction, merged bodyweight/waist by ID then date, guarded prototype keys, and stamped backups before serialization.
- **Domain & FITLOG interchange**: Normalized `exerciseKey` across Unicode accents, required a prior weight at or below load for `Rep PR`, mapped plural curl/calf exercises cleanly, deduplicated weekly activity sessions, supported FITLOG v3 `SUPERSET|<group>`, rejected `RPE < 1` and hybrid `EFFORT` + `MODE|segments`, and aligned incomplete-measure rules across History, Progress, CSV, and Coach exports.
- **UI/UX, accessibility & CSS**: Eliminated Demo-mode 390px horizontal overflow across tabs, removed nested `<main>` landmarks and double WebKit `<select>` arrows, synced Settings/Today copy and Safe Example bullets, added template delete confirmation, prevented double superset plate visualizers, memoized prior-exercise lookups, improved WCAG AA contrast (`--destructive`, placeholders, Gym Red), and refined HYROX control clearance.

See the [v127 changelog entry](../../CHANGELOG.md#v127--release) for the full summary.
