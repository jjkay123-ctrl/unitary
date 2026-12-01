# Paperclip AI — Unitary Integration Plan

**Status: PREPARED — DISABLED**

This file records the planned Paperclip integration and future business/revenue requirements for Unitary. It does not install, launch, or connect Paperclip, and it does not implement payment or monetisation features.

## Current state

- Paperclip is not installed by this repository change.
- No Paperclip server or background service is running.
- No AI agents are created or enabled.
- No GitHub Actions workflow, webhook, app installation, token, API key, or secret has been added.
- The Unitary website does not load or depend on Paperclip.
- Existing Unitary application files and Firebase configuration are not changed by this plan.

## Owner-only Paperclip control

- The Paperclip dashboard and all agent controls must be private and accessible only to the Unitary owner.
- Ordinary Unitary members, creators, and business accounts must not see Paperclip, its dashboard, agent names, internal task boards, logs, or management controls.
- Keep Paperclip on a separate private host, not inside the public Unitary interface.
- Use strong account protection and the minimum permissions needed.
- Agents may work only on owner-approved background tasks. Require the owner's approval before code is merged, production is changed, a deployment occurs, money is spent, or user/business data is accessed.
- Agents must never change the owner's account, remove the owner's access, change payment settings, issue refunds, set prices, or transfer funds on their own.
- Routine behind-the-scenes maintenance does not need to be presented as a human action. However, if users directly interact with AI or AI-generated content is presented as human-created, do not mislead users about that.

## Activation gate

Do not activate Paperclip until the Unitary owner explicitly approves activation after the public launch.

Before activation:
1. Choose a separate supported host for the Paperclip control plane. GitHub Pages is static hosting and cannot run the Paperclip server.
2. Review the current official Paperclip installation and security documentation.
3. Install Paperclip on the chosen host and keep its dashboard private.
4. Connect GitHub with the minimum repository permissions needed.
5. Configure agent/model access only after reviewing any provider costs and setting strict spending limits.
6. Keep agent actions approval-gated. Require human review before code changes, deployments, Firebase/security-rule changes, or handling user data.
7. Test on a separate branch or test copy before allowing any production work.

## Planned responsibilities

Potential roles, to be configured only after approval:
- Project coordinator: organise issues and development tasks.
- Code reviewer: review proposed changes and report risks.
- Test assistant: suggest and run approved tests.
- Maintenance assistant: identify updates and create review tasks.
- Business insights assistant: prepare reports on business-account activity and revenue performance using only approved, privacy-safe, aggregated data.

Agents must not independently deploy, change production data, change access controls, publish releases, change commercial terms, or perform financial transactions.

## Business accounts and revenue plan

Unitary should support dedicated **Business Accounts** for shops, service providers, organisations, and other legitimate businesses. This is a planned product requirement, not a feature implemented by this document.

### Business account features

- A business profile with business name, description, category, logo/profile image, contact details, location where voluntarily provided, opening hours, and links.
- A clear Business Account label so members can distinguish businesses from ordinary personal accounts.
- Optional business verification with a review process and clear rules; never imply that an unverified account is verified.
- Business posts, product/service showcases, photos and videos, offers, and announcements.
- A contact or enquiry button so interested members can reach the business.
- Basic insights such as profile visits, post reach, clicks, and enquiries, with privacy safeguards.
- A business dashboard to manage its profile, posts, campaigns, and billing information.
- Business accounts must follow platform rules and must not be allowed to spam members or impersonate other organisations.

### Possible ways Unitary can earn revenue

Introduce these gradually, after the platform is stable and users have clear value:

1. **Business subscriptions:** optional monthly plans for enhanced business tools, extra profile features, analytics, and campaign management.
2. **Promoted business posts:** businesses pay to promote posts or offers. Clearly label these as sponsored/promoted content.
3. **Advertising:** sell clearly labelled ad placements to suitable advertisers. Give users appropriate privacy controls; do not sell personal data.
4. **Featured business listings:** businesses may pay for clearly labelled featured placement in relevant discovery areas.
5. **Marketplace fees:** if Unitary later supports transactions between buyers and sellers, consider a clearly disclosed service fee. Do not launch payment collection until legal, safety, dispute, refund, tax, and payment-provider requirements are reviewed.
6. **Creator tools:** consider optional creator subscriptions or fan-support features later, with transparent fees and eligibility rules.
7. **Event and campaign promotion:** businesses and organisations may pay to promote eligible events or campaigns.

No revenue source is guaranteed. Test demand with a small, transparent pilot before introducing charges. Keep ordinary core social features usable without requiring a paid business subscription.

### Payments, records, and trust

- **Owner's preferred payout destination:** PayPal. Once the platform is eligible and the owner has a PayPal account that is legally permitted to receive commercial payments in the relevant country, configure Unitary's platform revenue payouts to that account. Do not assume PayPal availability, account eligibility, or automatic payout approval; verify current PayPal country features, fees, account requirements, and merchant terms before integration.
- The PayPal account must belong to the lawful business/owner receiving the revenue. Do not use another person's account without their informed authorisation and proper legal arrangements. Account holders must meet PayPal's age and eligibility requirements; a minor must not open or use an account in breach of those requirements. A parent/guardian and qualified adult business owner must handle any required account or business arrangements.
- Keep the PayPal email, account identifiers, API credentials, and payment secrets out of public code, GitHub commits, chat messages, and Paperclip agent prompts. Store required credentials only in secure server-side secret storage.
- Use an approved, reputable payment integration and verify payment notifications server-side before recording revenue. Never trust a browser redirect or client-side message as proof of payment.
- Consider locally suitable payment methods such as M-Pesa alongside card payments only after checking provider availability, fees, security, and legal requirements.
- Show prices, billing periods, fees, renewal terms, cancellation steps, and refund rules before a customer pays.
- Keep accurate transaction records and provide receipts and a way to contact support.
- Do not use deceptive ads, hidden charges, fake engagement, or sell members' personal information.
- Any business contracts, payment-provider onboarding, tax obligations, and financial accounts must be handled with appropriate adult support and professional guidance where required.

### Owner-only revenue oversight and payouts

- Provide a private owner dashboard showing revenue by source, business subscriptions, advertising sales, campaign performance, fees, refunds, payout status, and PayPal transfer references.
- The intended destination for Unitary's net platform revenue is the owner's eligible PayPal account, after payment-provider fees, refunds, chargebacks, taxes, and other lawful obligations are accounted for.
- Show gross revenue, deductions, net available balance, and payout history separately. Do not label gross sales as withdrawable profit.
- Restrict this financial dashboard to the owner and explicitly authorised finance administrators.
- Paperclip agents may prepare summaries and flag unusual trends using approved aggregated data, but must not set prices, approve advertisers, change billing, access full payment credentials, issue refunds, or move money.
- Require the owner's explicit approval for pricing changes, new revenue programmes, advertiser approvals, payment-provider connections, and financial actions.
- Any automated payout must be explicitly enabled by the owner, use a verified payment provider integration, have clear limits and audit logs, and comply with provider rules. Keep payouts manual until thoroughly tested.

## Official project

https://github.com/paperclipai/paperclip

Check the official documentation for current requirements and commands at activation time. The upstream project currently documents a Node.js 24.11+ requirement for its quickstart; requirements may change.

## Owner approval

Activation is **not authorised by this preparation file**. Obtain explicit owner approval before installing or starting services, connecting accounts, adding credentials, enabling agents, or launching any paid feature.
