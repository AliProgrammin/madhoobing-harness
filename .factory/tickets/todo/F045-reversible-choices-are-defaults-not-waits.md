---
id: F045
title: Reversible choices are defaults, not waits
milestone: M12
blocked-by: []
waiting-on:
owner: agent
---

## Goal

An agent takes a default for an order, priority or reversible choice and keeps building; only a ticket that cannot pass without the answer waits.

## Done when

- [ ] `AGENTS.md` (template and root), the `grill` skill and the stop-hook push text state: order, priority and reversible choices get a default, recorded with `./factory memory add`, and are not a reason for `ticket wait`.
- [ ] `./factory ticket wait` prints a warning when the same text already waits on another ticket, proved by a test.
- [ ] `./factory ticket wait` help text says a wait must name the default the agent takes if the user does not answer.
- [ ] Moving a waiting ticket prints the question it clears, proved by a test (audit R12).

## Notes

Sources: pain point P2, orlan D071, Agentic-lab D184, audit R1 of the rules. The engine text change belongs to B030 if both touch it; keep one wording.
