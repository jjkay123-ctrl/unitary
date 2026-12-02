# Unitary

Unitary is a responsive social-networking web MVP built with HTML, CSS, JavaScript and Firebase.

## Implemented in the web client
- Email/password sign-up, sign-in, sign-out and password reset
- Profile editing and profile picture uploads (Supabase Storage)
- Text, image and video posts
- Feed, likes, local saved-post bookmarks and basic search
- Community creation/listing
- Public groups with join, member list count and group text chat
- Short-video Reels (maximum 90 seconds checked in the browser; Supabase Storage upload limit 50 MB)
- Direct text messages addressed using a recipient Firebase UID
- One-to-one personal voice and video call signaling using WebRTC, with incoming accept/decline, mute, camera toggle, end-call and call history
- Responsive layout and light/dark theme

## Important features still pending
- Group voice/video calls for up to 50 participants. This requires a secure SFU service and a server-side token endpoint. Do not put LiveKit/API secrets in public JavaScript or GitHub.
- Push notifications when the browser is closed
- TURN relay service for reliable calls across restrictive networks
- End-to-end encryption, message delivery/read receipts, full moderation/reporting, account deletion and unique username reservation

Personal calls require both people to be online, a supported browser, HTTPS, and microphone/camera permission. The current WebRTC setup uses a public STUN server only; calls may fail on some networks without a TURN relay. Test with two separate signed-in accounts/devices. Reels duration is checked in the browser and is not a server-enforced media-duration limit.

Groups are currently public and any signed-in user can join. Group membership is separate from communities.

## Firebase setup and required rules deployment
1. Enable Email/Password under Firebase Authentication → Sign-in method.
2. Create Firestore Database in the Firebase project. Media files remain in Supabase Storage.
3. Ensure `config.js` contains the Firebase web app config.
4. Add `jjkay123-ctrl.github.io` to Firebase Authentication → Settings → Authorized domains.
5. **Deploy the updated `firestore.rules` from this repository in Firebase Console.** Supabase Storage access is controlled by the existing Supabase bucket policies; leave those policies in Supabase. GitHub Pages does not deploy database rules automatically.
6. In GitHub, set Pages to deploy from `main` and the repository root.

## Security and privacy
Firebase web configuration is public client configuration, not an admin secret. Security depends on correctly deployed Firebase rules and operational safeguards. Never commit service-account JSON, private keys or admin credentials. Messages and call signaling are not end-to-end encrypted. Review policies and obtain appropriate legal/privacy advice before public launch.

Saved posts are stored in the current browser only. Search scans a limited set of recent posts. Messaging and calls require the other person's Firebase UID.


## Group voice/video calling integration
- Added the group-call controls and LiveKit browser client module. Rooms are configured for a maximum of 50 participants.
- The group-call token endpoint is implemented in `functions/index.js`. It verifies Firebase Authentication tokens and checks Firestore group membership before issuing a short-lived LiveKit room token.
- Before group calls can run, deploy Firebase Functions, set the `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` secrets, create a LiveKit project, and set `LIVEKIT_URL` in the function environment. Never place LiveKit secrets in browser code or GitHub.
- Firebase Functions deployment may require a billing-enabled Firebase plan. Have the project owner/adult administrator review billing and provider terms before enabling it.
- Group calling is not live until the server endpoint and LiveKit credentials are configured and tested with multiple devices.
- Reels now include per-user like/unlike controls.
- Firestore group membership rules now allow a user to add only themselves; users cannot add other accounts to a group by manipulating the client.


### Deploying the group-call service
1. An adult project administrator should create/configure the LiveKit project and keep its API key and secret private.
2. From the repository root, run `firebase login` and `firebase use unitary-ce608` with the Firebase CLI.
3. Set the two private secrets: `firebase functions:secrets:set LIVEKIT_API_KEY` and `firebase functions:secrets:set LIVEKIT_API_SECRET`.
4. Deploy the token endpoint with `firebase deploy --only functions:createGroupCallToken`. When prompted for `LIVEKIT_URL`, enter the LiveKit server URL (the `wss://...` address from the LiveKit project).
5. Deploy the updated database rules separately with `firebase deploy --only firestore:rules`, or publish the complete contents of `firestore.rules` in Firebase Console → Firestore Database → Rules.
6. Deploy Storage rules separately with `firebase deploy --only storage` only if the Storage rules have changed.
7. Test calls with several separate signed-in accounts/devices. A code commit alone does not deploy Firebase rules or Cloud Functions.

Do not paste API secrets into ChatGPT, browser code, GitHub files, or public messages. Use an adult project administrator for provider accounts, billing decisions, and secret configuration.
