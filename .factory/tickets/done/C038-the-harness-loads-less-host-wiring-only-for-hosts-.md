---
id: C038
title: The harness loads less: host wiring only for hosts on the machine, two skills less, a shorter agreement, no Lavish code
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A project carries only the harness parts it uses, and each session loads fewer tokens.

## Why

Rule of the plan (D159): each version ships smaller. The user uses Claude Code and Codex. Each project carries `.cursor/` and `.opencode/` wiring. The agreement is at its limit of 19.9 KB. The app dropped Lavish (D146).

## Done when

- [x] `create`, `init` and `update` install the wiring of Claude Code always, and the wiring of Codex, Cursor and OpenCode only when that host is on the machine (its command is on the PATH) or the project already has files of that host that the harness did not write. `--hosts <list>` sets it by hand. `.factory/config` records the choice so that a later update on another machine does not flip it.
- [x] `update` removes the wiring of a host that is not chosen only when each file is unchanged from what the harness wrote. A changed file stays and is named. A test proves both. This replaces D067 for the choice of hosts: record it with `memory supersede`.
- [x] The `browser` skill merges into `browser-qa` (one skill that drives a browser and hands a page to the user). `update` retires the old folder by the existing retire rule when it is the unchanged harness copy. Each place that names `browser` points to `browser-qa`.
- [x] `adopt` is an optional skill, off by default, on in a project that already uses it.
- [x] The agreement template is at most 17,500 bytes. Move reference detail to the skill that owns it, and keep each rule that changes behavior. A test that checked a moved sentence now checks it in the skill. Lower both size limits in the tests to the new size plus 100 bytes.
- [x] No Lavish code, test or text stays in `madhoob-harness/` (prove it with a search), except the changelog lines of old versions.
- [x] The ticket records before and after: agreement bytes, count of skills on by default, count of files that `create` writes on a machine with Claude Code only, lines of `bin/factory.mjs`.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 897dfad C038 F100 F101 F102 F103 Harness version 45: a smaller harness, the recipe and feature map, steps by kind, the new-user pass, session grading

## Notes

Released in harness version 45 (commit 897dfad, bundle files e204db3).

Before and after, measured with `factory create` on a PATH with no other host:

| Measure | Version 44 | Version 45 |
|---|---|---|
| Agreement template bytes | 19,921 | 17,176 |
| Skills on by default | 13 | 11 |
| Files that create writes (Claude Code only) | 79 | 71 |
| Lines of bin/factory.mjs | 7,431 | 7,605 |

The CLI grew by 174 lines: the host choice, the retire rule for skill folders, the recipe file,
the step lists and the feature map warning. The Lavish code that left was small.

- Hosts: `--hosts` on create, init and update; `hosts:` in `.factory/config`. A host is chosen
  when its command is on the PATH (codex; cursor-agent or cursor; opencode) or the project has
  files of that host that no harness version wrote. update removes a host only when each of its
  files is a harness copy; a changed file keeps the host and is named. D171 is superseded by D186.
- On this machine codex, cursor-agent and opencode are on the PATH. So an update here keeps all
  four hosts in each project unless the user runs `factory update --hosts codex`.
- browser merged into browser-qa ("Hand a page to the user"). update removes an unchanged
  browser folder (the 4 shipped SKILL.md hashes), names a changed one, and rewrites the region.
- adopt: `optional: true`; init turns it on, create leaves it off, update keeps it where it is.
- Agreement: reference detail moved to harness-cli (cloud no-approval step, lost-ticket rule,
  job timeouts), parallel-agents (split briefs, lost agent, foreground), plan-review (approval
  on the open page, no direct Plannotator), browser-qa (end-to-end stack rules), grill (the
  reason for the first slice), config (heavy: 1). No behavior rule was deleted.
- Lavish: `grep -rni lavish madhoob-harness` finds only the VERSION_NOTES lines of versions 15,
  16 and 31. The retire entry for codex-lavish.mjs, its tests and its two fixtures left. The
  version 11 agreement fixture is now read from git history (ade1418).
- Tests: test/lean.test.mjs (C038 group, 9 tests). The 6 host tests failed before the code.
  The browser, adopt and size tests were written after the code.

## Checks

- 2026-11-13 green: nice npm test (in madhoob-harness, 721 of 721), node madhoob-harness/scripts/release.mjs --check
