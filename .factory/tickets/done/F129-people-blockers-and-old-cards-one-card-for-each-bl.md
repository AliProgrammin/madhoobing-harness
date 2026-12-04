---
id: F129
title: People, blockers and old cards: one card for each blocker, and a known "not yet" asks nothing
milestone: M26
blocked-by: [F128]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user says one time that a person or a team is not available, and no agent of the project asks again.

## Done when
- [ ] The project rules template has `## People` and `## Permissions`, and `factory people` lists and sets a person with a state: available, not yet, no.
- [ ] `ticket wait --blocker "<name>"` with a blocker in state "not yet" parks the ticket at once with no card. State "no" refuses and tells the agent to cancel or to change the design.
- [ ] Cards with the same blocker have one group card first: Not yet for all, No for all, or answer one by one. A group answer sets the state of the blocker in `## People`.
- [ ] Before the page becomes ready, the stop check gives one push to check each card that is older than 7 days: `ticket recheck <id> "<what you checked>"` keeps it.
- [ ] `memory supersede` and `memory retire` print each open ticket and card that names the old decision.
- [ ] The grilling skill has a fixed part for what a goal needs from outside: the live steps as one list to tick, each outside account for each feature, and the people. The agent writes the answers to the project rules.
- [ ] The skills say that a hand test is not a question: the agent tests with its own account, and the rest goes to the list of tickets that are ready to try.
- [ ] The full suite passes.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 2524208 F128: each card has real choices (Yes, No, Not yet or options), and each answer changes the board
- a5f32cc F129: people and permissions in the project rules, blockers that park with no card, and a check of old cards
- 03d615a F129: the list of top-level commands in the clean test names people
