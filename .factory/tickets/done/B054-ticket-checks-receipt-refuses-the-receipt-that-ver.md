---
id: B054
title: ticket checks --receipt refuses the receipt that verify run writes
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

`ticket checks <id> --receipt` accepts the receipt that `factory verify run` writes for that ticket.

## Done when

- [ ] Test: in a fresh project, `./factory verify run --scope x --label F001 "true"` then `./factory ticket checks F001 --receipt .factory/artifacts/verify-F001.json` exits 0 and records the check.
- [ ] A receipt that misses a required field is still refused with the named error.

## Notes

Found by the M1 blind verification on 2026-10-20 (.factory/artifacts/verify-M1-hosts.md). Today the second command exits 2: "error: receipt needs command, environment, revision, worktree (clean or SHA-256), scope, exitCode 0, startedAt and durationMs".

## Commits

- 32c6034 M1 verified: the harness runs on every agent host; F003 done, B054 opened
- 59b947a B054 ticket checks accepts the receipt that verify run writes

## Checks

- 2026-10-20 green: nice npm test - 559/559 pass, repro: verify run then ticket checks --receipt - exit 0
