---
id: F133
title: A screenshot or a video in the ticket, when the user asks for it
milestone: M27
blocked-by: [F132]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user watches the result of a feature in the ticket, for the features that the user selected.

## Done when
- [ ] `ticket proof <id> screenshot|video|none` records the request, and `goal proof screenshot|video|none` sets it for each ticket of the goal that has a screen.
- [ ] The grilling skill asks one time at the end of a plan: for which features, or for the full goal, the user wants a screenshot or a video. The agent recommends one choice with its reason.
- [ ] A ticket with a proof request cannot move to done with no image or video file on the disk. A ticket with no screen says so in one line.
- [ ] The browser-qa skill tells how to record the video with the steps of "How to try it", 10 to 60 seconds, and to name the environment that it shows.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
