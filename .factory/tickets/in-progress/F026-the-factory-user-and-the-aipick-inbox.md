---
id: F026
title: The Factory user and the AIPick inbox
milestone: M6
blocked-by: []
waiting-on: Open the mailbox factory@orbit.app, set the Factory user's password from Orbit's email, sign in as Factory once, create a token at Settings, Tokens with every scope, and put it in the SSM parameter /factory/orbit-env as ORBIT_TOKEN (or paste it in chat and I say where it goes).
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

## Checks

- 2026-09-05 green: npm test
