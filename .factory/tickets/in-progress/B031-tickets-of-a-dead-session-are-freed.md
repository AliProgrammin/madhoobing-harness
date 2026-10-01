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
