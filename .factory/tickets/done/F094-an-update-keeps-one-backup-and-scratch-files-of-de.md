---
id: F094
title: An update keeps one backup, and scratch files of dead sessions go
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An update leaves one backup. A project does not keep scratch files of sessions that ended.

## Why

Each `factory update` done by hand left a 1 MB backup, 4 in 2 days in each project. `.factory/state/` of one project held 25 scratch files of dead sessions.

## Done when

- [ ] `factory update` writes a backup of the harness files that it replaces to `.factory/state/update-backup/` before it changes them, and replaces the earlier backup. Older `update-backup-*` folders are deleted by the update. (Today the backup is a hand step of the rollout.)
- [ ] Scratch files in `.factory/state/` that carry the id of a session with no heartbeat for 7 days are deleted when a factory command runs. Files of a live session and files with no session id stay. A test proves both.
- [ ] Nothing outside `.factory/state/` is deleted by these two changes.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review
