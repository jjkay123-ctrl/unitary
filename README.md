# Unitary

Unitary is a responsive social-networking web MVP built with HTML, CSS, JavaScript and Firebase.

## Implemented in the web client
- Email/password sign-up, sign-in, sign-out and password reset
- Profile editing and profile picture uploads
- Text, image and video posts
- Feed, likes, local saved-post bookmarks and basic search
- Community creation/listing
- Public groups with join, member list count and group text chat
- Short-video Reels (maximum 90 seconds checked in the browser; Firebase Storage upload limit 50 MB)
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
2. Create Firestore Database and Firebase Storage in the same project.
3. Ensure `config.js` contains the Firebase web app config.
4. Add `jjkay123-ctrl.github.io` to Firebase Authentication → Settings → Authorized domains.
5. **Deploy the updated `firestore.rules` and `storage.rules` from this repository in Firebase Console.** GitHub Pages does not deploy Firebase rules automatically. Until these rules are deployed, new Groups, Reels and calling may fail with permission errors.
6. In GitHub, set Pages to deploy from `main` and the repository root.

## Security and privacy
Firebase web configuration is public client configuration, not an admin secret. Security depends on correctly deployed Firebase rules and operational safeguards. Never commit service-account JSON, private keys or admin credentials. Messages and call signaling are not end-to-end encrypted. Review policies and obtain appropriate legal/privacy advice before public launch.

Saved posts are stored in the current browser only. Search scans a limited set of recent posts. Messaging and calls require the other person's Firebase UID.
