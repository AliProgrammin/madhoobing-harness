---
id: C038
title: The harness loads less: host wiring only for hosts on the machine, two skills less, a shorter agreement, no Lavish code
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: harness45
---

## Goal

A project carries only the harness parts it uses, and each session loads fewer tokens.

## Why

Rule of the plan (D159): each version ships smaller. The user uses Claude Code and Codex. Each project carries `.cursor/` and `.opencode/` wiring. The agreement is at its limit of 19.9 KB. The app dropped Lavish (D146).

## Done when

- [ ] `create`, `init` and `update` install the wiring of Claude Code always, and the wiring of Codex, Cursor and OpenCode only when that host is on the machine (its command is on the PATH) or the project already has files of that host that the harness did not write. `--hosts <list>` sets it by hand. `.factory/config` records the choice so that a later update on another machine does not flip it.
- [ ] `update` removes the wiring of a host that is not chosen only when each file is unchanged from what the harness wrote. A changed file stays and is named. A test proves both. This replaces D067 for the choice of hosts: record it with `memory supersede`.
- [ ] The `browser` skill merges into `browser-qa` (one skill that drives a browser and hands a page to the user). `update` retires the old folder by the existing retire rule when it is the unchanged harness copy. Each place that names `browser` points to `browser-qa`.
- [ ] `adopt` is an optional skill, off by default, on in a project that already uses it.
- [ ] The agreement template is at most 17,500 bytes. Move reference detail to the skill that owns it, and keep each rule that changes behavior. A test that checked a moved sentence now checks it in the skill. Lower both size limits in the tests to the new size plus 100 bytes.
- [ ] No Lavish code, test or text stays in `madhoob-harness/` (prove it with a search), except the changelog lines of old versions.
- [ ] The ticket records before and after: agreement bytes, count of skills on by default, count of files that `create` writes on a machine with Claude Code only, lines of `bin/factory.mjs`.
- [ ] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
