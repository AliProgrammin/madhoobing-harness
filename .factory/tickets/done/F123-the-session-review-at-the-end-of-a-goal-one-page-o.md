---
id: F123
title: The session review at the end of a goal: one page of what was built and what the harness must learn
milestone: M24
blocked-by: [F121]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

At the end of a goal the user gets one short page: what changed for a person, and which lessons the memory and the harness take from the session.

## Done when

- [ ] A new command reads the transcripts of the goal without a model and prints a digest: the user's messages, the stops and their cause, the wait times, the failed commands, the memory lines that were opened.
- [ ] A new skill tells the agent to write the review as one plan with answer cards, with 2 parts.
- [ ] Part 1, what was built: the changes that a person sees in the product (screens and behavior), the new features, and the changes in the solution. Each item has one line, and the code detail (files and the diff summary) is folded under it.
- [ ] Part 2, what to learn: at most 5 proposals. Each one changes one memory line (add, merge, retire) or names one harness problem. No proposal rewrites the memory.
- [ ] The command applies only the proposals that the user approves.
- [ ] A session that read web pages or outside tool results is marked, and its proposals show the mark.
- [ ] The transcripts stay on the machine. The command sends nothing outside. A test proves that it opens no network connection.
- [ ] A real session review of one finished goal is in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-02 green: cd madhoob-harness && nice npm test (exit 0, verify-v76)

## Commits

- 5007e6b F123: session review - factory session review prints the facts of a session with no model and no network, the skill session-review writes the review page, and goal done gives the hint
