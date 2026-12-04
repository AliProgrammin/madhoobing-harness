---
id: F139
title: The app shows the short ticket, the proof, the 3 lines, Later, and a stopped session
milestone: M27
blocked-by: [F132, F133, F134, F137, F138]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees all of it in the app, with no terminal.

## Done when
- [ ] A ticket opens in its short form. An image or a video of the proof plays inside the ticket. A button asks for a screenshot or a video of one ticket.
- [ ] A project card starts with the 3 lines, and names an expired login.
- [ ] The board has a Later column before To do.
- [ ] A project card shows "Stopped by an error" with the minutes and a Continue button, and one banner comes for it.
- [ ] The app tests pass, and screenshots are in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- eaa0716 F139 F140: the short ticket with its proof, the 3 lines, Later, a stopped session, and the app tells the agent that the user sent a page
- 450a702 F139: the package checks of the app move a blank probe ticket with the ticket check off

## Evidence

- 2026-12-04 madhoobing-harness-ui/.factory/artifacts/F139 - The dashboard card with the 3 lines and a stopped chip, the board with Later, and a ticket in its short form
