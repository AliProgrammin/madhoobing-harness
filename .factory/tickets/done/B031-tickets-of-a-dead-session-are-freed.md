---
id: B031
title: Tickets of a dead session are freed
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A ticket held by a session that ended goes back to the free work, and two live sessions never get the same ticket.

## Done when

- [ ] Each session that runs a factory command writes a heartbeat under `.factory/state/`.
- [ ] `next` returns an in-progress ticket whose owner session has no heartbeat for 30 minutes, and says whose it was, proved by a test.
- [ ] Plain `next` reads `FACTORY_SESSION` or the host session id when `--session` is absent, so a live session's ticket is not given out (audit C10), proved by a test.
- [ ] `AGENTS.md` no longer says a stale timestamp is never proof; it names the heartbeat rule.

## Notes

Sources: P10, audit C10 and M2.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 3014534 B031 Free the tickets of a dead session
- 6a57acb M12 File B038-B041 from the B032 blind verification and the B031 review
- ee2e5ea F045 F046 B031 F048 F049 C027 One clear agreement with defaults, timeouts, heartbeats and safe secrets
- 97949cc F045 F046 B031 F048 F049 C027 Merge the agreement text; list the pre-commit hook, guard only the root credentials file, shorten the push text
