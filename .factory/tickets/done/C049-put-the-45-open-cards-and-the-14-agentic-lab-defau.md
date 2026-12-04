---
id: C049
title: Put the 45 open cards and the 14 Agentic-lab defaults through the new rules, with context for each project
milestone: M26
blocked-by: [F128, F129]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

Each project has few cards, each with clear buttons and enough context to answer cold.

## Done when
- [ ] Each project page starts with 2 or 3 sentences on what the project is and what its agents work on now.
- [ ] Each card says what the ticket is for, why the answer is needed, and what occurs for each button.
- [ ] Cards with the same blocker are one group. Hand tests are on the list of tickets that are ready to try.
- [ ] The 14 Agentic-lab cards that got "Take the default" are open again with Yes, No and Not yet.
- [ ] One list names each change, with the project, so the user can undo one.
- [ ] No card closes with an action on a live system.

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it

## Commits

- 6791a69 C049: the 6 cards of the harness project have real choices and context

## Evidence

- 2026-12-04 .factory/artifacts/C049/cards.md - One line for each card change in each project, with the undo command
