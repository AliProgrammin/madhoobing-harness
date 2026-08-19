---
id: B009
title: ticket new accepts a milestone that is still a stub
milestone: 
blocked-by: []
---

## Goal

A ticket cannot attach to a milestone that has no written definition of done.

45 tickets attached to milestones whose Goal still reads the scaffold placeholder. The read
side (show/list marking `undefined`) shipped already; this is the write-side block.

## The shape

`ticket new --milestone M2` refuses when M2's Goal is the placeholder or empty, with the hint
naming the file to write first. No override: writing two sentences is never the blocker.

## Done when

- [ ] ticket new against a stub milestone fails with the file path in the hint
- [ ] ticket new against a defined milestone works unchanged
- [ ] tests cover both

## Notes

From the transcript analysis, 2026-08-15.
