# Unitary

Unitary is an early-stage social-networking web application. The codebase contains a broad set of social features, but it is still under development and has not completed full browser, security, privacy, and end-to-end testing.

## Current architecture

- **Appwrite** provides email/password authentication and the primary application data adapter.
- Appwrite project: `Unitary`, region `sgp`; database: `unitary_main`.
- The Appwrite database contains 21 tables. The current browser adapter still stores most application records in the `unitary_documents` compatibility table while the data layer is being refactored.
- **Supabase Edge Functions** currently handle media upload/signing and LiveKit token requests. The browser upload flow calls `unitary-storage`; personal and group calls use `unitary-calls`; channel live streams use `unitary-livekit`.
- The Supabase project currently reports four active Edge Functions: `unitary-storage`, `unitary-calls`, `unitary-livekit`, and the older Firebase-based `livekit-token`. The current Appwrite client code does not use the legacy `livekit-token` endpoint; review it before any retirement.
- The Appwrite project currently reports two active Functions: `unitary-message-access` and `unitary-social-access`.
- An Appwrite Storage bucket named `unitary_media` exists, but the current browser upload adapter routes new media through the Supabase `unitary-storage` function. Do not assume the Appwrite bucket is the active upload destination.

## Data and migration notes

- Existing Firebase accounts and records have not been imported into Appwrite.
- Existing media references may point to the Supabase buckets `avatars`, `post-media`, and `chat-attachments`.
- The Supabase storage function verifies the signed-in user against Appwrite before processing uploads and signs media URLs after checking the requesting account.
- Never place Appwrite API keys, Supabase service-role/secret keys, LiveKit secrets, or service-account credentials in browser code or GitHub.
- Public client identifiers and publishable keys are not substitutes for server-side authorization.

## Implemented or partially implemented features

The current interface and code include email/password registration and login, email verification and recovery, profiles, posts with multiple media items, stories, Reels, reactions, comments and replies, follows and private-account controls, communities, groups, private messaging, notifications, channels, and individual/group calling integrations.

Feature presence in code is not proof that each workflow is production-ready. The Appwrite adapter, server functions, storage access, private-account rules, and all user journeys still require runtime tests with separate test accounts.

## Known limitations

- Google sign-in is disabled in the current interface until its Appwrite provider is configured and tested.
- Messages are **not end-to-end encrypted**. Do not describe them as E2E encrypted.
- Voice/video calling and group calling are wired to LiveKit token services, but connection, permissions, reconnect behavior, and device compatibility still require real-device testing. Group calls are configured for up to 50 participants; this limit has not been validated under load.
- Premium, Business Studio, and advertising pages are previews; subscriptions, business onboarding, ad billing, and campaign delivery are not connected.
- Account-deletion policy text exists, but the full deletion workflow must be implemented and tested.
- Moderation, reporting, abuse prevention, operational monitoring, backups, and a final legal/privacy review are required before a public launch.
- There is no verified active user base or revenue established by this repository audit.

## Development and release safety

The default branch is `main`. The `unitary-phase1-2` branch contains a small improvement to post-publishing feedback and validation; it is separate from the default branch and has not been deployed. Review and test it before merging.

Before public launch, test registration, email verification and recovery, profile editing and privacy, post/media publishing, media access, reactions, comments/replies, follows, group membership, private messaging, notifications, calling, account deletion, and authorization boundaries. A successful code commit or deployment does not mean the platform is production-ready.
