---
id: C046
title: The attention rule: each check-in says what the work is, what is asked, and what occurs with no answer
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

Each message that asks for the user's attention carries its own context, in the CLI, the skills and the app, because the user's attention is scarce.

## Done when

- [ ] The agreement states the rule in 2 lines at most, and its size stays in the byte limit.
- [ ] The agent needs the user only when it truly needs the user. Before a question goes to the user, the agent tries to answer it: it searches, it reads the memory, and it takes and records a default for a choice that it can undo.
- [ ] In a grilling round, the agent first answers each question that it can answer from the code, the memory and its own research. The plan lists those as "decided, with the reason", and the user can change one. Only the questions that need the user are answer cards.
- [ ] `factory ask` and `factory ticket wait` warn when a question has no context line and no default.
- [ ] The grilling skill, the report text and the stop hook text follow the rule: a headline first, then the detail.
- [ ] The grilling skill keeps 2 rounds as the target, and after the last round the agent works toward the goal as long as it can build.
- [ ] A test proves each warning.

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it

## Checks

- 2026-12-02 green: cd madhoob-harness && nice npm test (exit 0, verify-v74)

## Commits

- c6b245b C046: the attention rule - each check-in says what the work is, what is asked, and what occurs with no answer
