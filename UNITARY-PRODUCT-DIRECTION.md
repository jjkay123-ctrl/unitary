# Unitary product direction: social, premium, business and ads

Status: product specification for the next development phase. This document does not claim that the features below are already implemented or connected to payments, ad networks, or backend permissions.

## 1. Product identity and experience

Unitary should feel like a complete, familiar social network with its own product identity—not a pixel-for-pixel Instagram copy. Use established social patterns (feed, stories, short vertical video, profiles, follows, comments, direct messages) while keeping Unitary's own visual language, navigation, copy, icons, spacing and interaction details.

Experience principles:
- Human, editorial interface: clear language, useful empty states, natural labels, restrained motion and real content hierarchy.
- Make the main actions obvious: create, discover, follow, message and share.
- Avoid generic AI-sounding marketing copy, repetitive gradients, excessive animations and fake engagement.
- Responsive first: fast, readable on low-cost Android phones and slower connections; provide reduced-motion support and accessible contrast.
- Keep the existing Unitary logo and name. Do not copy Instagram's logo, exact screen layouts, proprietary assets or brand wording.

## 2. Core social experience

The familiar baseline:
- Home feed with posts, photos, short videos and stories.
- Reels-style vertical video viewer, creator profiles, likes, comments/replies, saves and sharing.
- Follow/follower relationships, public and private profiles, discovery and search.
- Direct messages, groups and communities.
- Clear content controls: report, block, mute, restrict, comment controls and account privacy.
- Creator tools: drafts, post insights, audience overview and content scheduling (where supported).

Ranking should prioritize followed accounts and relevant interests, with controls to tune recommendations. Clearly label sponsored posts; never disguise ads as ordinary user posts.

## 3. Unitary Premium

Use a free tier that remains genuinely useful. Premium should sell extra capability, not basic safety, privacy or access to friends.

Suggested paid benefits:
- Advanced creator analytics: audience trends, reach history, engagement breakdown and exportable reports.
- Scheduling and draft management for posts, stories and Reels.
- More profile customization: additional themes, profile sections and pinned content slots.
- Longer/high-quality media uploads only where storage and bandwidth budgets allow.
- Expanded creator tools: saved reply templates, link-in-bio tools and subscriber-only posts.
- Business/creator workflow tools: campaign reports, content calendar and team seats on eligible plans.
- Priority support queue, without promising guaranteed outcomes.

Never put these behind Premium: account security, reporting/blocking, core messaging, data export, account deletion, accessibility, or basic privacy controls.

Subscription design:
- Show the exact price, billing period, renewal terms and cancellation path before purchase.
- Support monthly and annual plans only after a payment provider and verified server-side receipt/webhook validation are implemented.
- Store entitlement state server-side; never trust a browser-only isPremium flag.
- Provide grace-period and failed-payment states, restore purchases where applicable, and a clear cancellation flow.
- Do not launch paid plans until payment, tax/refund obligations, customer support and entitlement tests are complete.

## 4. Business accounts and Business Studio

A person should be able to create a business presence from their existing Unitary account without creating a second personal login.

Business onboarding:
1. Choose “Create a business account”.
2. Enter business/display name, category, description, location or service area, contact channels and website/app link.
3. Add logo, cover image, opening hours (if relevant) and products/services.
4. Choose whether the business is a sole proprietor, registered business or organisation. Request verification documents only when needed for a specific verification or regulated category.
5. Accept business terms and submit. Show a pending/review state if verification is required.

Business Studio should provide:
- Business profile editor and public contact/action buttons.
- Multiple staff roles: owner, admin, editor, analyst and advertiser, each with least-privilege permissions.
- Posts, stories, Reels and product/service catalogue management.
- Inbox for customer enquiries, saved replies and lead labels.
- Insights: profile visits, reach, views, clicks, enquiries and campaign performance.
- Campaign creation, billing history, invoices/receipts and spending limits.
- Page ownership transfer, staff removal, account recovery and audit history.

Do not expose private customer data to every staff member. Record sensitive actions in an audit log. Require re-authentication for ownership, billing and payout changes.

## 5. Unitary Ads: self-serve advertising

Build a simple Ads Manager inspired by the general self-serve workflow used by major social platforms. Do not copy another platform's interface or imply affiliation.

Advertisers should be able to promote:
- Mobile apps (Google Play and Apple App Store links).
- Websites and landing pages.
- Products, services and local businesses.
- Events, videos, creator content and business profiles.

Campaign workflow:
1. Choose an objective: app installs, website visits, messages/leads, video views, reach or product enquiries.
2. Add the destination: app-store listing, website URL, Unitary profile or message destination.
3. Create the ad: upload image/video, write primary text and headline, add a call-to-action, preview placements.
4. Select audience: country/region, broad age eligibility, language and contextual interests. Avoid sensitive-attribute targeting and discriminatory exclusions.
5. Set budget and schedule: daily or lifetime budget, start/end date, campaign spending cap and pause control.
6. Submit for policy review. Show clear statuses: draft, in review, approved, rejected, active, paused, completed.
7. Report results: impressions, reach, video views, clicks, click-through rate, app-store clicks, leads/messages and spend. Only report installs or conversions when a reliable measurement integration confirms them.

App promotion measurement:
- Start with outbound app-store clicks and landing-page visits.
- Add approved app attribution integrations or a privacy-respecting SDK/event API later.
- Never claim installs based only on clicks.
- Give advertisers clear disclosure of measurement limits and consent requirements.

Ad safety and quality:
- Review ads before publication; scan destination links and creative assets.
- Prohibit scams, impersonation, deceptive claims, malware, prohibited goods and misleading financial/health claims.
- Provide a report-ad option, advertiser identity, appeal process and repeat-offender controls.
- Label every paid placement “Sponsored” or “Ad”.
- Do not sell personal messages, private account data or precise location histories to advertisers.

## 6. Meta Ads limitation

Meta should be an optional acquisition channel, not the foundation of Unitary's growth.

Default policy:
- Meta Ads spend is disabled by default while the marketing budget is zero.
- If paid marketing is later approved, cap Meta at no more than 10% of the total paid-acquisition budget unless the owner explicitly changes the policy.
- Prioritize organic content, creator partnerships, referral loops, community launches, app-store discovery, press and partnerships.
- Review cost per verified signup and retained user before increasing any paid channel.
- Never connect a Meta account or launch campaigns without explicit owner approval and a hard spending limit.

This limit applies to Unitary's own marketing spend. Advertisers using Unitary Ads Manager are separate customers and do not need Meta Ads to advertise on Unitary.

## 7. Monetisation and payout controls

Potential revenue streams:
- Premium subscriptions.
- Business profile subscriptions or advanced Business Studio plans.
- Sponsored placements sold directly through Unitary.
- Optional creator/business promotion tools.
- Future marketplace fees, only with transparent pricing and legal review.

Keep customer charges and platform earnings in auditable ledgers. Separate gross sales, provider fees, refunds, taxes, creator balances and withdrawable balances. Never let an AI agent transfer funds or change payout details without explicit owner approval and strong authentication. Do not promise PayPal or any other payout route until provider eligibility, country support, account ownership and compliance are confirmed.

## 8. Build order and release gates

Phase 1 — product foundation:
- Refine the existing feed/profile/reels navigation and copy.
- Add business-account data model, role permissions and Business Studio screens.
- Add premium plan display and server-side entitlement model in test mode only.

Phase 2 — business and creator tools:
- Business onboarding, staff roles, catalogue, inbox and insights.
- Creator analytics, scheduling and premium entitlement checks.

Phase 3 — Unitary Ads:
- Advertiser accounts, campaign drafts, review queue, budgets, sponsored placements and reporting.
- Begin with click-based reporting; add app-install attribution only after a verified integration.

Phase 4 — payments and launch:
- Integrate a supported payment provider with server-side webhook verification.
- Test refunds, failed payments, cancellation, payout reconciliation and spending caps.
- Security review, privacy review, moderation tests, accessibility and low-end Android performance tests.

## 9. Current implementation warning

The repository's README states that the current Appwrite rebuild still needs runtime verification, that no Appwrite Functions are deployed, and that calls are disabled pending a secure server endpoint. The premium, business and advertising systems described here are therefore requirements—not working features. Do not expose payment buttons, promise subscriptions, accept advertiser money or show fake analytics until the corresponding backend, permissions, moderation and payment integrations are implemented and tested.
