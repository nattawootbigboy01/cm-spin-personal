# CM-SPIN Cloud Backup setup

This branch contains Google sign-in and account-scoped Firestore Cloud Backup integration. Production remains unchanged until this branch is reviewed and merged.

## Firebase project requirements

1. Create a dedicated Firebase project for CM-SPIN. Do not reuse a project belonging to another app.
2. Add a Web app in Project settings and copy its Firebase web configuration.
3. In Authentication > Sign-in method, enable Google.
4. In Authentication > Settings > Authorized domains, add the published GitHub Pages host:
   `nattawootbigboy01.github.io`.
5. Create a Cloud Firestore database.
6. Publish the rules from `firestore.rules` to Firestore Rules before using Cloud Backup.

## Planned data layout

- `users/{uid}/records/{recordId}`: the signed-in user's link records.
- `users/{uid}/backups/{backupId}`: timestamped recovery snapshots.

All reads and writes must be scoped to the authenticated UID. Never publish permissive rules such as `allow read, write: if true`.

## Important safety requirements for the app integration

- Keep the current Local Storage data intact until the user explicitly starts the first cloud migration.
- First migration must merge by normalized URL and show a count of added / duplicate / invalid records.
- Do not silently overwrite cloud records with an empty local list.
- Keep local-first writes and show a clear pending / synced / failed status.
- Sign-out must not delete local records.
- Restore must require confirmation and create a fresh backup before replacing current data.
- Firebase web config is client configuration, not an admin credential. Never put service-account JSON or private keys in this static site.
- Firestore rules, not hidden UI controls, enforce account isolation.

## Implemented in this branch

- Google sign-in and sign-out; signing out never deletes local records.
- First-run migration explicitly confirms a merge by normalized URL and reports added, duplicate, and invalid counts.
- Local-first edits are retained in Local Storage and queued for cloud sync after migration.
- Cloud sync merges by normalized URL and latest `updated` timestamp.
- Deletions are propagated with per-user tombstones so another device does not silently resurrect removed entries.
- Cloud snapshots are created before migration when cloud records already exist and before a restore.
- Restore requires confirmation and preserves the current local list in the previous-snapshot slot.

## Important operational notes

- Deploy `firestore.rules` to the `cm-spin-personal` Firebase project before testing reads/writes.
- Test Google sign-in, first migration, add/edit/delete sync, second-device sync, and restore with a non-critical test list before relying on it.
- This static site contains only Firebase web client configuration. Never add service-account JSON or private keys.
- The production `main` branch and published GitHub Pages site remain unchanged until review and merge.
