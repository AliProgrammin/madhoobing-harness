---
id: B053
title: The stop status line stays one short line with many waits
milestone: M14
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

An allowed stop on waits shows the user one short line, however many tickets wait.

## Done when

- [x] Test: 13 waits give "Waiting on your answers to 13 tickets: F001, F002, F003 and 10 more. ./factory status lists them. No other action is needed."
- [x] Test: one 300-character wait is cut to under 160 characters.
- [x] Version 23 ships the engine, and every project is updated.

## Notes

User report 2026-10-06 from Agentic-lab: the F047 line pasted all 13 questions in full.

## Commits

- 4c3bd6c Retire the vault, hand the board a word for a human wait, and set how every agent writes
- 5050764 B053 One short status line for many waits; harness version 23

## Checks

- 2026-10-06 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs (544 pass), Agentic-lab stop hook: 'Waiting on your answers to 13 tickets: C074, C057, F157 and 10 more. ./factory status lists them. No other action is needed.'
