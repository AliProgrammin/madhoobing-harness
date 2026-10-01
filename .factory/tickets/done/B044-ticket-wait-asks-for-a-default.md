---
id: B044
title: ticket wait asks for a default
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

`ticket wait` warns when a question names no default.

## Done when

- [ ] Test: `ticket wait F001 "Which color?"` prints a warning that asks for `- default: <what you do>`; a question with `default:` prints none (verify-M12 2-A).

## Notes

From the M12 blind verification (`.factory/artifacts/verify-M12.md`), proof round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 0c2cbb1 B044 ticket wait warns when the question names no default
