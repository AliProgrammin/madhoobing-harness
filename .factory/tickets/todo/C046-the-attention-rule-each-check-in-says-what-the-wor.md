---
id: C046
title: The attention rule: each check-in says what the work is, what is asked, and what occurs with no answer
milestone: M24
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Each message that asks for the user's attention carries its own context, in the CLI, the skills and the app, because the user's attention is scarce.

## Done when

- [ ] The agreement states the rule in 2 lines at most, and its size stays in the byte limit.
- [ ] `factory ask` and `factory ticket wait` warn when a question has no context line and no default.
- [ ] The grilling skill, the report text and the stop hook text follow the rule: a headline first, then the detail.
- [ ] The grilling skill keeps 2 rounds as the target, and after the last round the agent works toward the goal as long as it can build.
- [ ] A test proves each warning.

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it
