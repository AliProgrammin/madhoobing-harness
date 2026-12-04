---
id: F126
title: A gate for questions, one question page for each project, and a stop check that old questions cannot open
milestone: M25
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

An agent asks only what truly needs the user, all its questions are on one page, and a question never stops work that needs no answer.

## Done when

- [ ] `factory ask` and `factory ticket wait` refuse a question with no `--needs` reason from the 7 reasons, and tell the agent to decide, record and continue.
- [ ] `factory questions` writes one plan file with a card for each open question that has a reason: topic, context, options, the default.
- [ ] `factory questions --open` shows that page in Interrogator, and the answers of the page go to their tickets and close the questions.
- [ ] The stop check lets an agent stop for questions only when no other work is left, and then marks the page ready. An old question alone never permits a stop without one push.
- [ ] A question with a default that is older than 3 days takes its default, and the status command lists it as decided.
- [ ] `factory status --json` returns the count of open questions, the page path and the ready mark.
- [ ] The skills tell the agent to check with its tools first and to ask all questions in one batch.
- [ ] The full suite passes, and one real round trip (ask, page, answer, ticket) is in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Evidence

- 2026-12-04 .factory/artifacts/F126/question-page.png (local only)

## Commits

- a4a3d94 F126: a gate for questions, one question page for each project, and a stop check that old questions cannot open
- 9c10e80 F126 F127: the app opens the question page in Interrogator through the CLI, and a card with no ticket has its reason as the topic
- 6db8761 F126: a second round of the question page starts - the review file of the last round moves to the state folder
