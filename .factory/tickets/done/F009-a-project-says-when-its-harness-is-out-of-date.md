---
id: F009
title: a project says when its harness is out of date
milestone:
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A project running an old harness says so the moment somebody opens it, instead of looking exactly
like a project that is current.

## Done when

- [ ] `VERSION` rises whenever the template changes in a way a project needs.
- [ ] `./factory next` and `./factory help` in a project whose `.factory/version` is behind say so
      in one line, and name `factory update` as the fix.
- [ ] The line says what is behind, not only that something is: the vendored CLI, the hooks, the
      agreement, or the ignore rules.
- [ ] A project that is current says nothing at all.
- [ ] It warns and never refuses. A stale project keeps working.
- [ ] A test covers a behind project, a current project, and a project with no version file.
- [ ] `npm test` green.

## Notes

**Measured on 2026-09-01.** All six projects on this machine run a stale `cli.mjs` and none has any
of the hooks shipped in B003. None of them says a word about it.

The reason is structural, and it is the same shape as the three false-report bugs fixed today: the
harness cannot tell you it is out of date, so being far behind looks exactly like being current.

`staleInstall` (`madhoob-harness/bin/factory.mjs:144`) is the only detection that exists, and it
catches one narrow case - the agreement naming a skill that is not on disk. It fires from `next`
(:2979) and `help` (:3271), which are the right places. Everything else is invisible: a stale CLI,
missing hooks, an old agreement, a board still buried by an old ignore rule.

A vendored `.factory/cli.mjs` has no templates beside it, so `haveTemplates()` is false and it has
nothing to compare itself against. It cannot diff its way to the answer. That is why the version
number is the mechanism: `VERSION` is already a constant at :1268 and already written to
`.factory/version` at :1277, but :1296 only ever compares that file against the same constant that
wrote it, so it detects nothing.

Comparing the project's file against the running CLI's constant is a few lines and it is enough. A
project on version 1 with a CLI that says 2 knows it is behind.

Two things worth getting right rather than fast:

- **Say what is behind.** "Your harness is old" makes somebody go looking. Naming the hooks, or the
  agreement, or the ignore rules tells them what they lose by waiting, and the version number alone
  cannot say that - so the message needs a small per-version note, or a check of what is missing on
  disk.
- **Never refuse.** A stale project must keep working exactly as it does now. This harness warns.

Related: B006, the vendored `update` reporting success having installed no hooks, is the same
defect one level up. F010 puts this in front of a person in the app.

## Commits

- fd505b7 board: F009 new, F010 new
- 1ed83e7 F009: update from a vendored CLI names what it could not refresh
- f4c8ef6 F009: a project says when its harness is out of date

## Checks

- 2026-09-02 green: npm test (239 pass); harness CLI next --peek on igrafx-trial (version 1) prints the harness behind line; this repository after update . prints nothing
