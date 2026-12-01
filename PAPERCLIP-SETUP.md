# Paperclip AI — Unitary Integration Plan

**Status: PREPARED — DISABLED**

This file records the planned Paperclip integration for Unitary. It does not install, launch, or connect Paperclip.

## Current state

- Paperclip is not installed by this repository change.
- No Paperclip server or background service is running.
- No AI agents are created or enabled.
- No GitHub Actions workflow, webhook, app installation, token, API key, or secret has been added.
- The Unitary website does not load or depend on Paperclip.
- Existing Unitary application files and Firebase configuration are not changed by this plan.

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

Agents must not independently deploy, change production data, change access controls, or publish releases.

## Official project

https://github.com/paperclipai/paperclip

Check the official documentation for current requirements and commands at activation time. The upstream project currently documents a Node.js 24.11+ requirement for its quickstart; requirements may change.

## Owner approval

Activation is **not authorised by this preparation file**. Obtain explicit owner approval before installing or starting services, connecting accounts, adding credentials, or enabling agents.
