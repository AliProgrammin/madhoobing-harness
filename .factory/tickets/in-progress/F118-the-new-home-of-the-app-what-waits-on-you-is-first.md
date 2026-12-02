---
id: F118
title: The new home of the app: what waits on you is first
milestone: M24
blocked-by: [F117]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The first screen of the app is the list of what waits on the user, across all projects, in the layout that the user selected.

## Done when

- [ ] The home lists each wait of each project, the oldest first, then ready for review, then working agents with one line each. Done work is folded.
- [ ] A real form submit in the built app proves it: an agent waits, the card shows, the user answers, the card leaves. A screenshot is in the ticket evidence.
- [ ] The view of one project is one click away.
- [ ] The app tests and the type check give exit code 0.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
