---
id: B079
title: Fix hooks: compaction 6KB cap, tunnel stop-hook, cloud-guard heredocs, codex single-pass
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.factory/hooks/, madhoob-harness/test/]
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added

## Checks

- 2026-11-20 green: node --import ./test/setup.mjs --test test/hooks-b079.test.mjs test/stop-hook.test.mjs test/cli-safety.test.mjs test/release.test.mjs (130/130 pass); release.mjs --check ok

## Commits

- eea8f18 B079 Harness v56: 6KB compaction cap, tunnel/service stop-hook fix, safe heredoc guard, single-pass Codex scan
