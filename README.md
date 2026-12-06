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
- New uploads in this rebuild go to the new Appwrite Storage bucket. Old Supabase media is not automatically copied.
- The current production website remains on the existing deployment until the Appwrite branch has been tested and approved.

## Current implementation notes

- Email/password registration and login are wired to Appwrite.
- User profiles and the existing social features are being adapted through the Appwrite compatibility layer.
- Google sign-in is hidden until an Appwrite Google OAuth provider is configured.
- Voice/video calls and group calls are temporarily disabled because their previous token endpoint relied on Firebase authentication. They must be rebuilt with a secure Appwrite-compatible server endpoint before being enabled.
- Messages are not end-to-end encrypted. Do not describe them as E2E encrypted until a reviewed encryption design and implementation are complete.
- The browser client contains only public project identifiers. Never put Appwrite API keys, LiveKit secrets, service-account credentials, or other private keys in browser code or GitHub.

## Safety and launch checks

Before public launch, test registration, verification and recovery emails, profile privacy, row/file permissions, upload/download access, comments, likes, group membership, messages, and account recovery with separate test accounts. Add moderation/reporting, abuse prevention, account deletion, backups, and a reviewed privacy policy. A successful code deployment alone does not mean the service is production-ready.

## Website

The existing live website remains available at https://unitary.runs-at.dev while the Appwrite rebuild is prepared on the `appwrite-rebuild` branch.
