# Coach Loop v144 Update Notes

**Release:** `v144` (`00144`)

## Summary

- **Sync, Merges & Recovery**: Fixed concurrent benchmark attempt merges (`mergeConcurrentState`), LWW `exerciseAliases` merges, benchmark result clearing when all attempts are deleted, `deletedAttemptIds` filtering, and `recoverDeleted` restoration of deleted benchmark attempts with fresh IDs.
- **Validation & Scope**: Rejected overlapping benchmark `attempts` / `deletedAttemptIds` and oversized `coachProfile` payloads in `validateSyncedState`; fixed subpath IndexedDB scoping (`localScopeSuffix`) for `/CoachLoop/*` and root subpaths; preserved `loggingStyle: "efforts"` when switching to `other` with retained efforts; respected explicit `weeklyCards` preferences without force-appending HYROX.
- **Tests**: Added `tests/v144-audit-fixes.test.ts`.
