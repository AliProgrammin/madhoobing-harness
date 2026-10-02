---
id: C028
title: Restore the app's harness files
milestone: M13
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The harness files of `madhoobing-harness-ui/`, removed on 2026-09-29 by an unknown process, are back as committed.

## Done when

- [ ] `git status` shows no deletion under `madhoobing-harness-ui/`.
- [ ] `./factory help` runs inside `madhoobing-harness-ui/`.

## Notes

Decision D112. C030 then updates it to version 21.

## Checks

- 2026-10-02 green: git status --short madhoobing-harness-ui (empty), cd madhoobing-harness-ui && ./factory help
