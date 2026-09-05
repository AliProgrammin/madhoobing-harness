---
id: F005
title: create and update install every host's wiring
milestone: M1
blocked-by: [F001]
waiting-on:
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A new project gets every host's wiring, an existing project receives it through `factory update`,
and `uninstall` takes all of it away again.

## Done when

- [ ] `factory create` produces a project whose hooks work on every host this version ships wiring
      for, with no manual step beyond what the host itself demands (Codex hook trust).
- [ ] `factory update` on a project built from the old template installs the engine and the
      adapters, and repoints the Claude wiring - it must not report `kept-yours` and do nothing.
- [ ] The retired `.claude/hooks/keep-going.mjs` is removed from an updated project, and its
      settings entry is replaced rather than duplicated.
- [ ] `factory uninstall --force` leaves no harness file behind, the retired stop hook included.
- [ ] A test builds a project from the old layout, runs update, and asserts every new file arrived.
- [ ] `npm test` green.

## Notes

`create` copies the template verbatim, so it needs nothing once the files exist. All the work is in
`update`, and there are four specific traps in `madhoob-harness/bin/factory.mjs`:

- `refreshHooks` (:1181-1203) scans only `templates/basic/.claude/hooks` for `*.mjs`. It has to
  learn `.factory/hooks/` as well.
- `PRIOR_HOOK_HASHES` (:1156-1164). Update refreshes a hook only when the project's copy hashes to
  a version we shipped before; anything else is `kept-yours` and left alone. The current
  `keep-going.mjs` sha256 must be added, or no existing project ever receives this work.
- `mergeSettings` (:1239-1284) decides which settings entries are ours by matching template hook
  filenames. Once `keep-going.mjs` no longer exists in the template, the old entry stops looking
  like ours and update leaves a dead hook behind next to the new one.
- `cmdUninstall` (:1036-1096) names `.claude/hooks/keep-going.mjs` by hand at :1044.

Decide and record: install every host's wiring always, or gate it behind a `--host` flag.
Installing everything is simpler, and an unused `.codex/hooks.json` costs nothing at runtime. A
flag adds a surface and a way to be half-installed.

Two vendored copies of the template exist and both go stale silently:
`madhoobing-harness-ui/resources/harness/`, refreshed by `scripts/embed-harness.mjs`, and each
project's own `.factory/cli.mjs`, which has no templates and can only report.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- e1ba529 board: progress, B001 to done, F005 to in-progress
- 45b60cc F005: create and update install every host's wiring

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test, cd madhoobing-harness-ui && npx vitest run
