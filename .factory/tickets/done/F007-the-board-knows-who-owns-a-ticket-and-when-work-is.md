---
id: F007
title: the board knows who owns a ticket and when work is cancelled
milestone: M2
blocked-by: []
waiting-on:
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Notes

## Checks

- 2026-09-01 green: npm test (224 pass), by hand: a required ticket cancelled, the milestone still completes and the hint says why

## Commits

- 607f6e0 board: F006 new, F007 new, F008 new
- c721fcc F007: the board records ownership, cancellation and what a milestone really needs
- be87624 board: F007 to in-review
- 4a86b53 F007: the docs the agent reads describe the board it has
- c09e913 board: F007 to in-progress
- 91f79b6 F007: a required outcome that is cancelled never strands its milestone
