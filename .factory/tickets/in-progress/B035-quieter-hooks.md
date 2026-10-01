---
id: B035
title: Quieter hooks
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

Hooks stop repeating themselves and stop failing on normal work.

## Done when

- [ ] `verify-reminder` ignores markdown, skills, generated and untracked files, proved by a test (P9, L4).
- [ ] `board-commit` unstages `.factory` when the commit fails, proved by a test (L5), and its time limit is raised.
- [ ] The Codex Lavish hook stops after the review ended, proved by a test (P11).
- [ ] `.codex/hooks.json` runs the hook by a path that works from any subfolder (L3).

## Notes

Sources: P9, P11, audit L3-L5.
