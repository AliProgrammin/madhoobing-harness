---
id: F130
title: One page and one chip for each project: plan questions first, then build cards
milestone: M26
blocked-by: [F128]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user opens one page for a project and finds each thing that waits for an answer.

## Done when
- [ ] `factory questions --open` shows the plans that wait for review and the build cards in one Interrogator session, plans first.
- [ ] The answers of a plan reach the agent that waits for that plan, and the answers of the cards reach their tickets.
- [ ] The app shows one chip for each project that counts both, and one click opens the page.
- [ ] The grilling skill says that the 7 reasons apply to a plan question too.
- [ ] The app tests pass, and a screenshot of the page with a plan and a card is in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Evidence

- 2026-12-04 madhoobing-harness-ui/.factory/artifacts/F130 - The dashboard with one chip for a plan and questions, the parked count, and the parked list

## Commits

- a245da6 F130 F131: one question page with the waiting plan first, one chip for each project, and parked tickets on the dashboard
