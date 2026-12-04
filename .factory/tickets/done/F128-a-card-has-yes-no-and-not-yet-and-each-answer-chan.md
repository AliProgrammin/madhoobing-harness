---
id: F128
title: A card has Yes, No and Not yet, and each answer changes the board
milestone: M26
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees on each button what occurs, and the answer cancels, parks or continues the ticket with no agent in the session.

## Done when
- [ ] `ask` and `ticket wait` take `--yes "<what occurs on yes>"`. The card then has Yes, No and Not yet, each with what occurs. No button is "Take the default".
- [ ] A card for money, a step with no undo or a limit needs `--yes` or `--option`. With neither, the command refuses and says why.
- [ ] No recommended mark goes on the choice that does nothing, unless the agent names a recommended choice.
- [ ] "No" on a ticket with no work started cancels it with the reason, and the output lists each ticket that depends on it. On a ticket with work, `next` tells the agent to finish without that step or to cancel.
- [ ] "Not yet" parks the ticket: no card, `next` skips it, `status --json` lists it under `parked`, and `ticket unpark <id>` brings the card back.
- [ ] `--needs other --why "<why none of the 7 fits>"` is accepted, the card says that it is outside the 7 reasons, and `status --json` counts such cards.
- [ ] The tests of the question page pass, with a test for each answer type.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 4d1ae69 F128: plan approved - fewer questions, milestone M26 and its tickets
- 2524208 F128: each card has real choices (Yes, No, Not yet or options), and each answer changes the board
- 9a4841a F128: the harness-dream skill - read the sessions of each project and propose harness improvements on one plan page
