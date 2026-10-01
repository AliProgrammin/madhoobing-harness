---
id: B041
title: A live session keeps its heartbeat while it works
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A session that works for more than 30 minutes without a factory command keeps its tickets.

## Done when

- [ ] Test: a Claude Code tool call in a session touches that session's heartbeat, so `next` from another session does not free its ticket.
- [ ] Codex and OpenCode refresh the heartbeat at the points their adapters run, or the limit is stated in AGENTS.md.

## Notes

From the review of B031: the heartbeat is written only by factory commands.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 6a57acb M12 File B038-B041 from the B032 blind verification and the B031 review
- 37a6d99 B038 B039 B040 B041 F047 Keep CR files, user hooks and live sessions; say what an allowed stop waits on
- 39721df B041 F047 Merge main; the agreement names what refreshes a heartbeat and the stop hook's wait line
