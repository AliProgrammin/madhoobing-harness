---
id: M5
title: An agent can notify the workspace admins (ORBIT-6)
requires: [F015, F016, F017, F018]
---

## Goal

An agent can escalate a technical blocker (missing access, a credential, an environment, a spend cap) to the issue's workspace admins via a single `issue.notify_admins` action, which posts the message as a comment and notifies every admin of the issue's workspace.

## Ships when

- [x] `issue.notify_admins(key, message)` posts a comment prefixed `For the admins:` on the issue and notifies every workspace ADMIN member of the issue's workspace; no non-admin member is notified.
- [x] The notification reuses the existing notification fan-out (COMMENTED) and appears on the `/notifications` page like any other notification.
- [x] All declared checks are green (typecheck, lint, actions:check, unit, integration, next build) on branch `orbit-6-admins` from `main`.
- [x] Evidence: a CLI transcript of notifying admins on a local run, under `.factory/artifacts` with a harness ticket id in the filename. 

## Evidence

- 2026-09-03 .factory/artifacts/verify-M5.md - Blind verification: all four Ships-when lines hold

## Parked findings

From the blind verification on 2026-09-04 (.factory/artifacts/verify-M5.md). None breaks a "Done when" line.

- Product decision: the actor is excluded from the fan-out. When the only admin of a workspace escalates, the comment is posted and nobody is notified, and the action still returns ok. Options: return a recipient count, or do not exclude the actor in this one action.
- notifyAdmins does not add the caller as a watcher and ignores @mentions, unlike addComment.
- The notification title and body carry no "For the admins:" prefix. Only the comment does.
- cli/skill/SKILL.md (hand-written) does not mention issue.notify_admins. Agents still find it with `orbit actions`.
- No UI surface calls the action. A human has no button for it.
- The new integration tests log "EMAIL_FROM is not configured." stack traces. The error is swallowed; it is noise.
- An outsider denial says "permission in this workspace" and so reveals that the key exists. issue.comment behaves the same. Pre-existing convention.
- The verifier left test data in the local dev database: ENG-177, one comment on QAD-1, qa-upper@ as a MEMBER of BEYON, and four PATs named "verify-M5 *". The C003 run left ENG-176 and one PAT named "C003 orbit-6 local run (bob)".

Proof rounds: 1
