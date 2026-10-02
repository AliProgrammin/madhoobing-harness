---
id: C030
title: Every harness project on this machine runs version 21
milestone: M13
blocked-by: [B048, C028]
waiting-on:
owner: agent
---

## Goal

Every harness project on this machine runs version 21, and the user's own uncommitted work is untouched.

## Done when

- [ ] Each project under `~/Documents/Projects` with `.factory/version` reports 21, except the release and hotfix checkouts named in the report.
- [ ] In each project, the update commit holds only harness paths. `git status` before and after shows the same user changes.
- [ ] A kept agreement or hook is resolved with the `harness-rollout` skill, or named in the report.

## Notes

Release checkouts (`Agentic-lab-release-m38`, `Agentic-lab-hotfix-f195`) are separate branches: skip them unless they are the live working copy.
