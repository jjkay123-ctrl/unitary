# Unitary

Unitary is a responsive social-networking web MVP built with HTML, CSS, JavaScript and Firebase.

## Implemented
- Email/password sign-up, sign-in, sign-out and password reset
- Profile editing and profile picture uploads
- Text, image and video posts
- Feed, likes, local saved-post bookmarks and basic search
- Community creation/listing
- Direct text messages addressed using a recipient Firebase UID
- Responsive layout and light/dark theme

## Firebase setup
1. Enable Email/Password under Firebase Authentication → Sign-in method.
2. Create Firestore Database and Firebase Storage in the same project.
3. Ensure `config.js` contains the Firebase web app config.
4. Add your GitHub Pages host to Firebase Authentication → Settings → Authorized domains.
5. Review and deploy `firestore.rules` and `storage.rules` in Firebase Console or using Firebase CLI. Do not launch with permissive test rules.
6. In GitHub, set Pages to deploy from `main` and the repository root.

## Not implemented
Voice/video calls, 50-person group calls, push notifications, end-to-end encryption, in-product moderation/reporting, automated account deletion and unique username reservation are not active features.

Saved posts are stored in the current browser only. Search scans a limited set of recent posts. Messaging requires the recipient's Firebase UID.

## Security
Firebase web configuration is public client configuration, not an admin secret. Security depends on correctly deployed Firebase rules and operational safeguards. Never commit service-account JSON, private keys or admin credentials. Review the policies and obtain appropriate legal/privacy advice before public launch.
