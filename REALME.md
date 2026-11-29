# REALME — Unitary implementation status

## Implemented in the current web client
- Firebase email/password account registration and login
- Password reset request and logout
- Profile editing and profile picture upload
- Text, image and video post publishing
- Recent feed, likes and basic search
- Local saved-post bookmarks
- Community creation and listing
- Direct text messaging using the recipient Firebase UID
- Responsive layout and light/dark theme

## Not implemented
- Voice/video calls and group calls (including 50-person rooms)
- Push notifications
- End-to-end encrypted messages
- Automated account deletion and data export
- In-app report/appeal tools and moderation dashboard
- Username uniqueness enforcement or advanced discovery

## Required before public launch
- Enable Firebase Authentication email/password.
- Add the GitHub Pages hostname to Firebase authorized domains.
- Create Firestore and Storage, then deploy reviewed security rules.
- Test all flows using two separate test accounts.
- Set up abuse reporting, moderation, backups, monitoring and deletion workflows.
- Complete operator/support contact information and obtain legal/privacy review.

## Testing note
A successful code upload or syntax check does not prove Firebase email delivery, database rules, storage rules or live user workflows. Those must be tested against the actual Firebase project.
