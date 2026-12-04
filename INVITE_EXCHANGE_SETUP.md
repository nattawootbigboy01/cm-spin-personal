# CM-SPIN Invite Exchange backend

This backend adds a small, opt-in invite URL exchange pool. It is an independent implementation, not Link Master's private backend.

## What it does
- Uses Firebase Anonymous Authentication so the visitor does not create an account or sign in with Google.
- Lets a visitor submit one HTTPS invite URL to the shared pool.
- Lets another visitor claim an available URL from someone else.
- Keeps invite-pool reads and writes server-only through callable Cloud Functions.
- Records that the visitor clicked the received link as `opened`.

## What it does not do
- It does not log in to Coin Master or Facebook.
- It does not add friends, accept invitations, automate taps, or verify game rewards.
- `opened` means only that the visitor clicked the link. It is not proof that the game accepted it.
- A pool with no other participants has no incoming invite to return. Seed links must come from consenting players.

## Firebase setup
1. Open Firebase project `cm-spin-personal`.
2. Authentication > Sign-in method: enable **Anonymous**. Keep Google enabled only if you still want the separate personal Cloud Backup feature.
3. Confirm Cloud Firestore is created.
4. Cloud Functions deployment requires the Firebase project to be on the Blaze billing plan. Set budget alerts before deploying; usage can incur charges.
5. Install Firebase CLI and deploy from the repository root:
   ```bash
   npm install -g firebase-tools
   firebase login
   cd functions
   npm install
   cd ..
   firebase deploy --only functions,firestore:rules --project cm-spin-personal
   ```
6. Wait for deployment to finish, then reload CM-SPIN. The exchange panel uses the `asia-southeast1` region.

## Data and safety
- The app uses an anonymous Firebase UID for the exchange; no email or password is requested.
- Invite URLs are visible to the participant who claims them. Submit only links you intend to share.
- Firestore client rules deny direct access to `invitePool`; Cloud Functions validate and update queue state.
- The first version allows one active invite per anonymous UID. It is a starter exchange pool, not a verified clone of Link Master's undisclosed processing engine.
