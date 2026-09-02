---
id: B006
title: the vendored update says updated when it installed no hooks
milestone: 
blocked-by: []
waiting-on:
---

## Goal

An update that could not install the harness's own files says so, naming what it skipped.

## Done when

- [ ] `./factory update` run from a project's vendored CLI names every surface it could not
      refresh - hooks, settings and the agreement - not skills alone.
- [ ] A project whose durability hooks are missing is not told it is updated when they are still
      missing.
- [ ] `core.hooksPath` being unset is reported the same way.
- [ ] A test asserts the vendored path's report against what is actually on disk afterwards.
- [ ] `npm test` green.

## Notes

Found on 2026-09-01 by B003's second blind verification round.

Reproduced: a project missing `board-commit.mjs` and `.githooks/`, updated with its own
`.factory/cli.mjs` rather than the harness's. The gitignore was fixed and `.factory/agents/` was
made, but no hook was installed and `core.hooksPath` was not set. The only note printed was:

```
skills were left alone: .factory/cli.mjs has no copy of them to refresh from
```

which names skills only. `haveTemplates()` gates hooks, settings and the agreement in the same way
(`madhoob-harness/bin/factory.mjs:1617-1620`), and the message does not say so. So a user reads
"updated", believes the board now commits itself, and it does not.

This is the same class as B002: a report that describes an outcome that did not happen. It is the
third of them found today, all in different commands, which is the argument for making the rule
general rather than fixing each one as it appears - a report is a claim, and a claim nothing checks
against the disk is a check that passes without checking.

## Commits

- 310d87f board: B005 to done, B006 to in-progress
- 6993d78 B006: the vendored copy carries the honest update

## Checks

- 2026-09-02 green: npm test (234 pass); vendored ./factory update on a project with .githooks and board-commit.mjs deleted names each missing file and core.hooksPath
