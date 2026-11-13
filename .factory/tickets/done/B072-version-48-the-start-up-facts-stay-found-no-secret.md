---
id: B072
title: Version 48: the start-up facts stay found, no secret in a ticket, and the fixes of the check of version 47
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The 9 projects get version 48 after 44 with no lost start-up facts, no secret in a tracked file, and the six defects of the check of version 47 fixed.

## Done when

- [x] The agreement, verify and browser-qa say that an empty verify.md means the facts are in `# Try it yourself` of memory.md; next says it one time per project; `./factory memory show try` prints that section. The agreement stays at or under 17,500 bytes.
- [x] Each value of credentials.md (after = or :, table cells after the first, code spans) and generic secret shapes are hidden as [hidden] in each free text the CLI copies into a tracked file; a normal sentence stays.
- [x] ticket evidence refuses a link inside the project that points outside it, with outside-project.
- [x] skills list in a project shows "optional" after a space; skills enable in a project works or prints where to run it; help agrees.
- [x] The stop hook sees nice, timeout, env, and a subshell with cd as a call that takes work, with a test for each, and the read-only forms stay quiet.
- [x] update with no --hosts and no hosts: line never removes host wiring, and prints how to choose hosts.
- [x] The hung-job rule and the one-heavy-command rule are back where an agent reads them.
- [x] update adds its .gitignore comment block once.
- [x] The full suite passes and release --check exits 0, as version 48.

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added

## Notes

Released as harness version 48. Tests: test/review-v48.test.mjs, 14 tests; 12 failed on version 47
(a1c8045), and 2 are guards that pass on both (a filled recipe hears nothing; a normal sentence
passes the filter).

- The filter covers: the hand-off note of `session limited`, the text and `--tried` of
  `ticket wait`, and each argument of `report`. The outbox lines take the same values, so they are
  covered too. `factory ask` writes to `.factory/state/`, which git does not track: not filtered.
- Matcher: the change in version 47 (B070, audit HOOK-M5) made `ranWork` read the launcher
  word, which dropped nice, timeout, env and a subshell. `ranWork` now skips those launchers;
  the HOOK-M5 test (grep, cat, peek stay quiet) stays green.
- update with no --hosts and no hosts line: a host with any file in the project is kept, and
  update prints "hosts kept as found: ... To choose them: factory update --hosts claude,codex".

## Checks

- 2026-11-13 green: nice npm test (777 of 777, v48), node madhoob-harness/scripts/release.mjs --check

## Commits

- dd9d60b B072 Harness version 48: the start-up facts stay found, no secret in a ticket, and the fixes of the check of version 47
