---
id: F117
title: 3 mocks of the new home: one list of what waits on you, for all projects
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user selects the layout of the new home before the build.

## Done when

- [ ] 3 different layouts exist as local HTML files, each with the real states: waits on you, ready for review, working, done today.
- [ ] Each mock shows one question card with its context, numbered options, the default and the age of the wait.
- [ ] Each mock shows the "decided without you" list.
- [ ] The 3 files open in Brave, one command for each file, and the user selects one in a plan with answer cards.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 6bc5523 F116 F117: the app notifies you when an agent waits and opens that session; 3 mocks of the new home
