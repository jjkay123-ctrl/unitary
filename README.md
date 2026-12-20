# Unitary

Unitary is a responsive social-networking web application. This rebuild uses Appwrite for authentication and application data, with a dedicated Appwrite Storage bucket for new media.

## New backend

- Appwrite project: `Unitary`
- Project ID: `6b15246600225c07055d`
- Region: Singapore (`sgp`)
- Database: `unitary_main`
- Media bucket: `unitary_media`
- Registered web hostname: `unitary.runs-at.dev`

The Appwrite database has initial tables for profiles, posts, comments, likes, follows, communities, community memberships, groups, group memberships, messages, notifications, saved items, calls, stories/Reels, chats, time capsules, skill exchanges, polls, memory timeline, and trusted circles. A compatibility document table is used by the current web client while the data layer is being refactored.

## Data protection and migration decision

- This is a clean start. Existing Firebase accounts and data are left in the old Firebase project; they are not imported or deleted.
- The existing Supabase project, its buckets, files, records, and policies are left untouched.
- New uploads in this rebuild go to the new Appwrite Storage bucket. Authenticated users can create files; file-level security remains enabled and each upload receives explicit read/update/delete permissions. Old Supabase media is not automatically copied.
- The current production website remains on the existing deployment until the Appwrite branch has been tested and approved.

## Current implementation notes

- Email/password registration and login are wired to Appwrite. New accounts are signed out after signup and must verify their email before they can log in; verification-link handling is included.
- The Appwrite data adapter scopes document IDs by collection and parent, and private profile rows are not granted public read access. The adapter and all social flows still require runtime verification.
- Comment creation now fails closed when its parent post/story cannot be found; a missing parent no longer silently turns a comment public. This is a client-side guard, not a substitute for server-side authorization or runtime privacy testing.
- Google sign-in is hidden until an Appwrite Google OAuth provider is configured.
- Old Firebase-style calls in the browser app have been renamed to a neutral Unitary compatibility interface; this does not connect to Firebase.
- No Firebase Functions integration remains in the rebuild code. The Appwrite project currently has zero Functions deployed; do not assume any server-side call service exists.
- Voice/video calls and group calls are temporarily disabled because their previous token endpoint relied on Firebase authentication. They must be rebuilt with a secure Appwrite-compatible server endpoint before being enabled.
- Messages are not end-to-end encrypted. Do not describe them as E2E encrypted until a reviewed encryption design and implementation are complete.
- The browser client contains only public project identifiers. Never put Appwrite API keys, LiveKit secrets, service-account credentials, or other private keys in browser code or GitHub.

## Safety and launch checks

Before public launch, pass automated syntax checks and real browser tests for registration, verification and recovery emails, profile privacy, row/file permissions, upload/download access, comments, likes, group membership, messages, and account recovery with separate test accounts. The current branch is not ready for registration: the compatibility adapter, authorization rules, and end-to-end user flows still require runtime testing. Add moderation/reporting, abuse prevention, account deletion, backups, and a reviewed privacy policy. A successful code deployment alone does not mean the service is production-ready.

## Website

The existing live website remains available at https://unitary.runs-at.dev while the Appwrite rebuild is prepared on the `appwrite-rebuild` branch.


### Audio sharing
Posts and 24-hour stories support audio uploads alongside photos and videos. Audio playback is provided by the device's built-in media controls; uploads are limited to 50 MB.


## Automated browser tests

GitHub Actions runs the Playwright smoke suite on desktop Chromium and mobile Chromium. The public checks cover page loading, the PWA manifest, and the main stylesheet.

Optional sign-in checks for the two dedicated test accounts are included in `tests/accounts.spec.js`. The email addresses are already configured in the workflow. To enable both checks, add only these two password secrets under **GitHub repository → Settings → Secrets and variables → Actions → New repository secret**:

- `UNITARY_TEST_USER_A_PASSWORD` — password for `johnmarkfarming671@gmail.com`
- `UNITARY_TEST_USER_B_PASSWORD` — password for `unitarysupport@gmail.com`

Use dedicated test accounts only, with permission from the account owner/guardian. Enter passwords directly into GitHub's secret form; never put them in source files or send them in chat. The tests remain safely skipped until the passwords are configured. Both accounts must already be registered and email-verified. The login checks only confirm that each account can enter the app; they do not yet verify messaging, posts, follows, or other cross-account features.
