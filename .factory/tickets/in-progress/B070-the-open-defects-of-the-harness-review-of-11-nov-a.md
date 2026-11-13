---
id: B070
title: The open defects of the harness review of 11 Nov and the parked findings are fixed
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: harness45
---

## Goal

The defects that the review of 11 Nov and the later checks found in the harness source are fixed.

## Why

The plan of 12 Nov had a step 5 that was never started: the heavy-lock fix, the security gaps, the small bugs and the parked findings. The findings are in `.factory/artifacts/audit-2026-11-10/` (independent-review.md, cli.md, hooks.md, tests.md, update-rollout.md) and under `## Parked findings` in the milestone files (M000, M18, M19, M21, M22).

## Done when

- [ ] Each finding in those files that is about `madhoob-harness/` source and is still true on HEAD has a fix and a test that failed first, or a line in this ticket that says why it stays (with the user's decision that covers it).
- [x] It includes: `memory add` prints 'index: 1 lines'; `next` writes no claim for an `ask`; the review port record is per project, so two projects can take one port; the heavy-check lock defect named in the audit; the security gaps named in the audit.
- [x] A finding that is no longer true is listed as 'already fixed in version N'.
- [x] The ticket has the full list: finding, source file, fixed / stays / already fixed.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan

## Notes

Released in harness version 46. The first line of "Done when" is not met: the findings marked
"open" below have no fix and no user decision yet. The ticket stays in progress for them.

## Findings

Status words: **fixed in 46** (fix and a test that failed first, in `test/review-fixes.test.mjs`),
**already fixed in N** (checked on HEAD), **stays** (with the reason), **open** (still true or not
checked in this session; no fix and no user decision yet).

### The items this ticket names

| Finding | Source file | Status |
|---|---|---|
| `memory add` prints "index: 1 lines" (M21) | bin/factory.mjs | fixed in 46 (add, retire, index) |
| `next` writes no claim for an `ask` (M21) | bin/factory.mjs | fixed in 46 |
| The review port record is per project (M21, M18) | plan-review/review.mjs | fixed in 46: one record for the user, `/tmp/factory-review-port-<uid>` |
| Heavy lock: dead holder and many waiters run two checks (cli H1) | bin/factory.mjs | fixed in 46: one breaker at a time frees a dead lock; reproduced in round 0 of 6 before the fix |
| Heavy lock: a killed holder's check continues beside the next (cli H2) | bin/factory.mjs | fixed in 46: a live process group keeps the lock |
| Security: hand-off note writes the agent's last 300 characters into a tracked ticket (review 2d.4) | bin/factory.mjs | fixed in 46: values of credentials.md and key-shaped tokens are cut out |
| Security: board-commit can commit credentials.md (hooks M7) | hooks/board-commit.mjs | fixed in 46: pathspec excludes the file |
| Security: `ticket evidence` takes a path outside the project (cli L11) | bin/factory.mjs | fixed in 46: refused with `outside-project` |
| Security: board text in hook output (review 2d.2) | hooks/engine.mjs | already fixed in 35 (titles are quoted and cut: `quote()`) |
| Security: `npx -y lavish-axi` with no version (review 2d.5) | templates | already fixed in 31 (Lavish removed) |
| Security: nothing lists hooks that differ from the shipped ones (review 2d.3) | bin/factory.mjs | open: update names them as "kept as yours", `status` does not |
| Security: pre-commit guards only the root path; `--no-verify` passes (hooks L15) | .githooks/pre-commit | stays: the root-only guard is the design written in the hook (a template copy passes); `--no-verify` is git's own switch |

### cli.md

| Finding | Status |
|---|---|
| C1 two sessions get one ticket | already fixed in 37 (B063) |
| H1, H2 heavy lock | fixed in 46 (above) |
| H3 slot take gives one slot to two agents | already fixed (live sessions got slots 1 and 2 on HEAD) |
| H4 a second session moves a live ticket | already fixed in 37 (B063) |
| H5 goal done with an in-progress ticket and no milestone | fixed in 46 |
| M1 `$` corrupts the frontmatter | fixed in 46 |
| M2 a duplicate memory id deletes an entry | already fixed (entry kept on HEAD) |
| M3 memory text forges a heading | fixed in 46 (refused) |
| M4 two receipts in one minute share a file | open: not checked again |
| M5 two waiters remove a stale board lock | open |
| M6 owner "Agent" completes the milestone | fixed in 46 |
| M7 a kill mid-move leaves no session | open |
| M8 a move past an open blocker says nothing | fixed in 46 (warning `blockersOpen`) |
| L1, L2 target missing case, quotes | open |
| L3 status "-1 min ago" | already fixed (0 of 6 on HEAD) |
| L4 D1000 | fixed in 46 |
| L5 a dated heading under Try it yourself moves | open (the section is legacy from version 45) |
| L6 milestone requires on CRLF | already fixed (reads the frontmatter on HEAD) |
| L7 flag errors ignore --json | fixed in 46 |
| L8 `ticket show --json` status is the folder | open: the app reads the field; a change needs a decision |
| L9 `ticket new --help` | fixed in 46 |
| L10 bracket title read as a list | fixed in 46 |
| L12 EPIPE stack trace | already fixed (quiet on HEAD) |
| L13 lock folder missing gives exit 4 | fixed in 46 (`heavy-lock` error) |
| L14 agent start overwrites a brief | open |
| L15 old hand-off note shown to later sessions | open |
| L16 next sorts B and C before F | open: changes the order of each board; needs a decision |
| L17 duplicate-id hint names the second path | open |
| L18 session limited with no git says "none" | fixed in 46 |
| L19 next with no session gets a held ticket | stays: documented in help |
| L20 "still name it" | fixed in 46 |
| Review 2d.7: an empty ticket file is handed out | fixed in 46 (a file with no valid id is skipped) |

### hooks.md

| Finding | Status |
|---|---|
| H1 background task hides work; H3 budget reset; M2 repeated push; M3 any next lifts the pause; M4 peek fallback writes; M6 Codex outside git | already fixed in 35 (B062) |
| H2 a question is pushed as an early stop | already fixed in 35 (F084) |
| M1 D017 and the engine disagree | open (record, not code) |
| M5 `tookWork` true for read-only commands (`next --peek` matches) | open |
| M7 board-commit can commit credentials.md | fixed in 46 |
| M8 context-recovery shows another session's next step | open |
| M9 Cursor frees tickets on each error | stays as written in cursor.mjs: the payload does not say which error |
| L1 to L17 | open: not checked one by one in this session, except L15 (stays, above) |

### update-rollout.md

| Finding | Status |
|---|---|
| C1 hand lines in the skills region are lost | stays: the region is generated and says so in its own comment ("Edit a skill, not this region") |
| C2 settings merge drops a project command in our group | open |
| C3 update overwrites a project's own ./factory | fixed in 46 |
| C4 a stamped skill folder is replaced whole | open: the stamp is the ownership rule (B004); a change needs a decision |
| H1 no downgrade guard | already fixed in 32 (B061) |
| H2 a kept agreement leaves a split install | open |
| M1 update is not atomic | open (one backup exists since 43) |
| M2 a retired or unknown stamped skill stays | partly fixed in 45: browser is retired by hash; other names open |
| M3 the app bundle has no equality check | already fixed in 33 (release --check compares the bundle) |
| M4 the nested board of the app | already fixed (C039 removed it) |
| M5 the release skills | already fixed in 33 (F079) |
| M6 this repository is not a version 30 install | already fixed (this repository is on 46) |
| L1 to L6 | open: not checked one by one |

### tests.md

Test quality findings (weak tests, flaky tests, machine-dependent tests). Not checked in this
session. One new machine dependency: the C038 host detection reads the PATH; the helpers of
factory, stop-hook and cli-safety now pass `--hosts`, init tests still read the PATH.

### Parked findings of M000, M18, M19, M21, M22

Most are about the runner, the app or other projects, not `madhoob-harness/` source. The
harness-source items: M18 "update lists factory as written when unchanged" fixed in 46 for a
project's own file only, otherwise open; M18 version parsing (`abc`, `33.5`) open; M21 decision
match needs every word open; M22 C039 items (B009, B011, B013, B014, B017) open; M000
`refreshHooks` cannot retire a hook already fixed in 13 (RETIRED_HOOKS).
