---
id: F152
title: Question cards with real context, real choices and a recommendation
milestone: 
blocked-by: []
waiting-on:
owner: agent
made: 96
session: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
---

## Goal

Each question card gives the user real context, a short real question, real choices and the agent's recommendation with its reason.

## For whom and why

The user answers agent questions on the question page. Before this change, cards were bare yes-no questions with ticket ids, and 7 of them closed by themselves after 3 days.

## How to try it

1. In this repo, run ./factory questions --open.
2. Read a card: the headline is the question, then About, Why this needs you, What is going on, What I tried, If you do not answer, and Why I recommend.
3. See the Recommended tag and the Accept recommended button.
4. Run ./factory ask "Which colour?" --needs look --option "A - a" --option "B - b": the CLI refuses it with needs-context.

## Done when

- [x] ask and ticket wait refuse a question with no --context of 12 words or more, with no --recommend "<label> - <why>", or with more than 35 words
- [x] The card shows the question first, the context, what was tried, what occurs with no answer, the choices and the recommendation with its reason
- [x] A yes-no, money, no-undo or limit card stays open after 3 days; only a safe choice default is taken
- [x] Each wait and ask hint in the skills, hooks, agreement and help passes the gate
- [x] The 7 questions that closed by themselves are on the question page again in the new form

## Steps

- [x] Build the smallest slice that runs
- [x] Build the rest
- [x] Check it as a user
- [x] Add its entry to the feature map in `.factory/verify.md`
- [x] Remove what the change orphaned (the no-context warning)

## Evidence

- 2026-12-08 .factory/artifacts/verify-F152.json - full suite and guard tests pass on this Mac, harness v97

## Commits

- e9f4105 F152: question cards with real context, real choices and a recommendation (harness v97)
