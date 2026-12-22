# Unitary rebuild

This branch starts the rebuild from the supplied Claude HTML and Markdown exports.

## Current foundation
- Supabase email/password sign-up, sign-in, password reset request and sign-out.
- Automatic profile row creation on account registration.
- Profile editing (display name, username, bio, public/private flag).
- Text posts, feed, likes and comments.
- Follow action wired to the existing `unitary-social-supabase` Edge Function.
- Row Level Security enabled on all public app tables.

## Backend
- Supabase project: `xyjpstrnyeiqhbajkxbs`
- Client uses the Supabase publishable key only. Never put a secret/service-role key in browser code.
- SQL source: `supabase/schema.sql`
- Existing Edge Functions are retained; they are not automatically assumed compatible with every frontend module.

## Important status
This is the first functional foundation, not the complete social network. Stories, reels/video, image uploads, real-time chat, voice/video calls, communities, marketplace, creator tools, notifications, monetization and payment flows still need implementation and security testing. The supplied artifact labels many of these as demo-only. No payments or charges are enabled.

## Deploy
The site is a static HTML app for GitHub Pages. The custom domain file `CNAME` is intentionally preserved. Review the branch and merge it into `main` to publish.
