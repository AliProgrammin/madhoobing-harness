---
id: F026
title: The Factory user and the AIPick inbox
milestone: M6
blocked-by: []
waiting-on:
owner: agent
---

## Goal

AIPick is the factory's one inbox in Orbit, and the bridge acts there as its own user, Factory. The
bridge config names one inbox project and a list of codebases, each with a name, a one-line
description for routing, a session and a checkout. Decisions: `.factory/memory.md`, 2026-09-05.

## Done when

- [ ] The Orbit project AIPICK exists in the Beyon workspace, with the Factory user as a member.
- [ ] The Orbit user Factory (factory@orbit.app) exists. Its token sits in the SSM parameter `/factory/orbit-env` as `ORBIT_TOKEN`, placed unread. The bridge's `whoami` on the runner answers Factory.
- [ ] `~/.factory-bridge/config.json` has the new shape: `inbox` (one project key) and `codebases` (name, describe, session, checkout, repo). The bridge refuses the old `projects` shape with a message that names the change.
- [ ] The bridge polls the inbox alone. A ticket in any other Orbit project is never picked up, proved by a test.
- [ ] The bridge tells its own comments apart by the Factory user's name, proved by a test where a person named Admin replies and is heard.
- [ ] `npm test` green. The bridge on the runner runs the new config and reports no error over two cycles.

## Notes
- 2026-11-09 Cancelled in the hygiene review: the AIPick bridge runs on the runner, and D113 says the runner is gone. Code landed (470e384) but the wait (ORBIT_TOKEN in SSM on the runner) cannot pass.

## Checks

- 2026-09-05 green: npm test

2026-09-05: the mailbox is not real. The user authorized direct database account setup. Reuse the existing Factory identity. Use a short-lived password setup flow through the existing Orbit page so the user can choose the password without email. Do not change other accounts or Orbit source.

2026-09-05 setup proof: the live account is Factory, member, not banned, with id 142ecdb4-93e2-49ac-84c6-b8ca66f0f3b8. The deployed Better Auth version is 1.6.23. Its reset and verification-storage modules match the inspected source. Live auth uses hashed identifiers and revokes this user's sessions on reset. A separate reviewer confirmed the required hash and one-use consumption. One verification record was created for this exact account, with a 15-minute expiry at 2026-09-05 06:21:15 UTC. The persistent runner browser opened Orbit's existing setup page and confirmed two password fields and the Set new password button. No password was set by the agent. No account role, application code, or schema changed. Login, Factory API token placement, and the attachment proof still wait on the user.

2026-09-05: the setup link expired before the user submitted it. The user asks the agent to complete it. Renew only the reset identifier in the already-open Factory form, then click its submit button. Do not read the password fields. Confirm the reset result and whether sign-in still needs the user.

2026-09-05 result: the existing reset identifier was renewed for 15 minutes. The agent clicked Set new password on the filled form without reading either password field. Orbit returned HTTP 200 and status true. The browser reached the login page, with factory@orbit.app filled in. A read-only database check confirmed the same Factory account, emailVerified true, member role unchanged, and the reset token consumed. The password is set. Sign-in and API token placement still wait on the user.

2026-09-05: Factory browser sign-in is confirmed. The native attachment proof on AIPICK-5 passed. The bridge API token still needs separate setup; browser sign-in does not replace that token.

## Commits

- 6a922eb M6: AIPick milestone and tickets F026-F030, plan approved
- 470e384 F026: one inbox and a list of codebases in the bridge config
- ae9dda2 board: F027 and F029 freed, F026 code landed
- fe94bb0 F026: Open direct password setup for the Factory account
- 0373613 F026: Complete the Factory password reset
- 883bc0f F032: point the identity finding at F026 and park the runner's missing Playwright chrome
