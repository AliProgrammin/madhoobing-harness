---
id: F015
title: Parallel agents need an owner lock and a reorient command
milestone: 
blocked-by: []
---

## Goal

Two agents cannot hold the same ticket, and a compacted session can re-learn the loop in one command.

Evidence: parallel subagents were kept apart by prose warnings only ("HARD CONSTRAINTS - other
agents are working concurrently"); after /compact the agreement survived as one paragraph and
the agent had to be reminded of the loop by a hook.

## The shape

- `ticket move <id> in-progress --owner <name>` records the owner; a second owner is refused
  until the first releases or the ticket leaves in-progress.
- `factory reorient` prints the operative loop, the board state, and the top hint - one command
  a fresh or compacted session runs to stand up again. `next` already carries most of this;
  reorient adds the loop text itself.

## Done when

- [ ] a second owner on an in-progress ticket is refused
- [ ] the owner clears when the ticket moves on
- [ ] factory reorient prints loop, board and next hint
- [ ] tests cover the lock and the reorient output

## Notes

From the transcript analysis, 2026-08-15.
