# CM-SPIN Cloud Backup setup

This branch prepares the security boundary for Google sign-in and Firestore sync.
It does not enable cloud sync until a Firebase project is configured and the app integration is completed.

## Firebase project requirements

1. Create a dedicated Firebase project for CM-SPIN. Do not reuse a project belonging to another app.
2. Add a Web app in Project settings and copy its Firebase web configuration.
3. In Authentication > Sign-in method, enable Google.
4. In Authentication > Settings > Authorized domains, add the published GitHub Pages host:
   `nattawootbigboy01.github.io`.
5. Create a Cloud Firestore database.
6. Publish the rules from `firestore.rules` to Firestore Rules.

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

## Current state

The production site remains unchanged. This branch contains the initial Firestore security rules and setup plan only. Google authentication, sync, conflict handling, and cloud restore are not yet active.
