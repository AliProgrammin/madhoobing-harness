---
id: F013
title: the agreement cuts the ceremony: verify at boundaries, one agent per small ticket
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The agreement spends verification and delegation where they pay, so a ticket's time goes to the
build and not to the checking of it.

## Done when

- [ ] The template agreement says blind verification runs at a milestone end or before a push,
      and never per ticket. A ticket's own proof is its checks and, at normal risk, one review.
- [ ] The template agreement says one agent builds one ticket that fits in an hour, and
      subagents are for work that runs side by side, not for a small change.
- [ ] The `verify` skill's "pick the moment" section says the same, so the skill and the
      agreement do not disagree.
- [ ] The previous agreement hash is in `PRIOR_AGREEMENT_HASHES`, and `factory update` on a
      project made from the old template refreshes the agreement, proved by the existing test.
- [ ] `VERSION` and `test/template.lock` move with the template.
- [ ] `npm test` green.

## Notes

The numbers, measured on Agentic-lab over 59 agent hours and 35 tickets on 2026-09-02: build 41
percent, verify 45 percent, rework after verification 14 percent. One-agent tickets took 14
minutes at the median. Tickets with two or more agents took 54. The user's decision is in
`.factory/memory.md`: cut the ceremony, keep the harness, then measure one milestone.

The agreement already leans this way (`## How much verification`, `## Subagents`) but the words
still let a per-ticket blind verification through. Make the boundary rule plain. Small change,
text only, and the `writing-for-agents` skill applies.

## Commits

- fe5f329 board: F013 filed, F010 and F013 in progress
- 7ca83df F013: verify at boundaries, one agent per small ticket

## Checks

- 2026-09-02 green: npm test (239 pass); update . refreshed this repository's agreement and verify skill with the new text
