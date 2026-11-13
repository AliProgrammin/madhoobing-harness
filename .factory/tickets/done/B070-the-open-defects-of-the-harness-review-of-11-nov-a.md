---
id: B070
title: The open defects of the harness review of 11 Nov and the parked findings are fixed
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The defects that the review of 11 Nov and the later checks found in the harness source are fixed.

## Why

The plan of 12 Nov had a step 5 that was never started: the heavy-lock fix, the security gaps, the small bugs and the parked findings. The findings are in `.factory/artifacts/audit-2026-11-10/` (independent-review.md, cli.md, hooks.md, tests.md, update-rollout.md) and under `## Parked findings` in the milestone files (M000, M18, M19, M21, M22).

## Done when

- [x] Each finding in those files that is about `madhoob-harness/` source and is still true on HEAD has a fix and a test that failed first, or a line in this ticket that says why it stays (with the user's decision that covers it).
- [x] It includes: `memory add` prints 'index: 1 lines'; `next` writes no claim for an `ask`; the review port record is per project, so two projects can take one port; the heavy-check lock defect named in the audit; the security gaps named in the audit.
- [x] A finding that is no longer true is listed as 'already fixed in version N'.
- [x] The ticket has the full list: finding, source file, fixed / stays / already fixed.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- b566770 B070 Harness version 46: fixes from the harness review of 11 Nov
- a1c8045 B070 Harness version 47: the second round of the harness review fixes

## Notes

Released in harness version 46 (commit b566770) and version 47. Round 2 was asked by the
coordinator on 2026-11-13: fix each Critical, High and Medium finding, take reversible defaults
(D187), fix or reason each Low finding, and fix the tests that can hide a defect. No row is open.

## Findings, final (version 47)

Each row has one status: **fixed in N** (a fix and a test), **already fixed in N** (checked on
HEAD), **stays: <reason>**, or **default taken** (recorded in D187). No row is open.

### The items this ticket names

| Finding | Source | Status |
|---|---|---|
| `memory add` prints "index: 1 lines" | bin/factory.mjs | fixed in 46 |
| `next` writes no claim for an `ask` | bin/factory.mjs | fixed in 46 |
| Review port record per project | plan-review/review.mjs | fixed in 46 |
| Heavy lock: dead holder and waiters (cli H1) | bin/factory.mjs | fixed in 46 |
| Heavy lock: killed holder's check continues (cli H2) | bin/factory.mjs | fixed in 46 |
| Hand-off note into a tracked ticket (review 2d.4) | bin/factory.mjs | fixed in 46 |
| board-commit can commit credentials.md (hooks M7) | hooks/board-commit.mjs | fixed in 46 |
| Evidence path outside the project (cli L11) | bin/factory.mjs | fixed in 46 |
| Board text in hook output (review 2d.2) | hooks/engine.mjs | already fixed in 35 |
| Unpinned `npx` of the old review tool (review 2d.5) | templates | already fixed in 31 |
| Hooks that differ from the shipped ones are not listed (review 2d.3) | bin/factory.mjs | fixed in 47: `status` lists them under `install` |
| An empty ticket file is handed out (review 2d.7) | bin/factory.mjs | fixed in 46 |

### cli.md

| Finding | Status |
|---|---|
| C1 two sessions get one ticket | already fixed in 37 |
| H1, H2 heavy lock | fixed in 46 |
| H3 one slot for two agents | already fixed (live sessions get 1 and 2) |
| H4 a second session moves a live ticket | already fixed in 37 |
| H5 goal done with an in-progress ticket and no milestone | fixed in 46 |
| M1 `$` corrupts the frontmatter | fixed in 46 |
| M2 a duplicate memory id deletes an entry | already fixed (kept on HEAD) |
| M3 memory text forges a heading | fixed in 46 |
| M4 two receipts in one minute share a file | fixed in 47: the default name has the second and the pid |
| M5 two waiters remove a stale board lock | fixed in 47: the lock names its holder; one breaker at a time frees a dead lock; release only of the own lock. A dead lock is taken at once, not after 10 s |
| M6 owner "Agent" completes the milestone | fixed in 46 |
| M7 a kill mid-move leaves no session | fixed in 47: the fields are written first, each by a temp file and a rename; the folder rename is the last step. No fail-first test: the kill timing is not deterministic |
| M8 a move past an open blocker says nothing | fixed in 46 |
| L1 a missing target case is a regression | fixed in 47 |
| L2 target command loses its quotes | fixed in 47 |
| L3 status "-1 min ago" | already fixed |
| L4 D1000 | fixed in 46 |
| L5 a dated heading under Try it yourself moves | stays: the section is a legacy part since version 45, and the move is the designed repair for a decision appended below it |
| L6 milestone requires on CRLF | already fixed |
| L7 flag errors ignore --json | fixed in 46 |
| L8 `ticket show --json` status is the folder | default taken (D187): kept, the app reads it; the help says so |
| L9 `ticket new --help` | fixed in 46 |
| L10 bracket title read as a list | fixed in 46 |
| L11 evidence path outside the project | fixed in 46 |
| L12 EPIPE stack trace | already fixed |
| L13 lock folder missing | fixed in 46 |
| L14 agent start replaces a brief with no word | fixed in 47: `replaced: true` and a warning |
| L15 old hand-off note shown to later sessions | fixed in 47: shown only while no session took the ticket |
| L16 next sorts B and C before F | default taken (D187): kept; the help, the comment and harness-cli say so |
| L17 duplicate hint names one copy | fixed in 47: names both |
| L18 session limited with no git says "none" | fixed in 46 |
| L19 next with no session gets a held ticket | stays: documented in `help next`; OpenCode has no session id to pass |
| L20 "still name it" | fixed in 46 |

### hooks.md

| Finding | Status |
|---|---|
| H1, H3, M2, M3, M4, M6 | already fixed in 35 (B062) |
| H2 a question is pushed as an early stop | already fixed in 35 (F084) |
| M1 D017 and the engine disagree | already fixed: D164 superseded D017 |
| M5 `tookWork` true for read-only commands | fixed in 47: `ranWork` in engine.mjs reads the launcher and skips `--peek`; all 4 adapters use it. `cd ../other && ./factory next` still counts: stays, the hook does not track the folder of each command |
| M7 board-commit can commit credentials.md | fixed in 46 |
| M8 context-recovery gives another session's step | fixed in 47: passes `--session` |
| M9 Cursor frees tickets on each error | stays: the Cursor payload does not say which error, as cursor.mjs records |
| L1 the wait line is not on every host | fixed in 47: harness-cli says which hosts show it |
| L2 the spent note goes to the user on Codex | stays: Codex accepts only the keys of its schema, and systemMessage is the one for a note |
| L3 OpenCode frees no ticket at a limit | stays: OpenCode holds no ticket, so it has none to free |
| L4 a dead-session push does not say takeover | already fixed: next names the old holder and `--take` free |
| L5 verify-reminder silent for a milestone closed before the first stop | stays: the first stop has no earlier state; the move to done already prints milestoneComplete |
| L6 verify-reminder wakes after goal done | fixed in 47 |
| L7 cloud-guard false positives in quotes | already fixed in 37 (a quote-aware parser; checked on HEAD) |
| L8 cloud-guard cloud false positives and gaps | stays: D134, no cloud-guard change; the audit recorded it only |
| L9 the local deny list is not in the agreement | fixed in 47: harness-cli names it (the agreement is held to its size) |
| L10 board-commit commits a video | fixed in 47: mp4, mov and webm are ignored |
| L11 board-commit unstages the user's staged files | fixed in 47 |
| L12 hooks throw when state cannot be written | already fixed in 35 (claude and codex exit 0 on HEAD) |
| L13 a number as cwd throws in codex.mjs | fixed in 47 |
| L14 an old agent record is in flight for ever | fixed in 47: older than 7 days is not shown |
| L15 pre-commit guards only the root path | stays: the design written in the hook; `--no-verify` is git's own switch |
| L16 a job's clock starts at the first stop | stays: the hook payload carries no start time for a job |
| L17 findRoot five times | stays: each hook is a standalone file that a host runs, and a shared import couples the guard hooks to the stop engine |

### update-rollout.md

| Finding | Status |
|---|---|
| C1 hand lines in the skills region are lost | stays: the region is generated and its own comment says so |
| C2 the settings merge drops project commands | fixed in 47: one command at a time, on the exact hook path |
| C3 update overwrites a project's own ./factory | fixed in 46 |
| C4 a stamped skill folder is replaced whole | fixed in 47, default taken (D187): a folder with a file that no version shipped is kept and each file named |
| H1 no downgrade guard | already fixed in 32 |
| H2 a kept agreement leaves a split install | fixed in 47: `status` and a plain `next` say that the agreement is kept at an old version |
| M1 update is not atomic (./factory a folder) | fixed in 47: a ./factory of the project is never read |
| M2 a retired or unknown stamped skill stays | fixed in 45 for browser by hash; the C4 rule keeps any other stamped folder with unknown files and names them |
| M3 the bundle has no equality check | already fixed in 33 |
| M4 the nested board of the app | already fixed (C039) |
| M5 the release skills | already fixed in 33 |
| M6 this repository is not a version 30 install | already fixed |
| L1 an empty heartbeat folder in the template | fixed in 47: removed, and create and init copy no scratch state |
| L2 a deleted harness section comes back | stays: D135, AGENTS.md holds the harness words only |
| L3 output styles are not in the hash script | fixed in 47: SHIPPED_STYLE_HASHES |
| L4 a dry run names AGENTS.md twice | fixed in 47 |
| L5 update does not name memory migrate | already fixed in 43 (the command left) |
| L6 a fresh clone has no core.hooksPath | fixed in 47: `status` and a plain `next` say so |

### tests.md

| Finding | Status |
|---|---|
| Host detection reads the PATH of the machine | fixed in 47: test/setup.mjs puts stub hosts first on the PATH in each test process |
| The user's global git config | fixed in 47: test/setup.mjs sets GIT_CONFIG_GLOBAL=/dev/null, GIT_CONFIG_NOSYSTEM and a fixed identity |
| The real machine heavy lock (heavy.test B058) | fixed in 47: runs only inside verify run --heavy, never takes the real lock |
| "a created project passes its own checks" has no assertion | fixed in 47 |
| "every command has help detail" checks 4 of 19 | fixed in 47: all commands |
| bare factory prints help: exit code only | fixed in 47 |
| action list misses ask, climb, stop | fixed in 47 |
| memory and goal-done errors accept any nonzero code | fixed in 47: exit 2 |
| a missing required root skill passes C027 | fixed in 47 |
| caffeinate test flaky | already fixed (a stub on the PATH) |
| error codes that no test names | stays: a coverage gap, not a test that hides a defect; parked |
| tests that freeze wording, copies of the implementation | stays: style; parked |
| real sleeps and time limits | stays: they fail loudly on a slow machine and hide nothing; parked |
| temp folders with no clean-up | stays: disk use, not a hidden defect; parked |
| the git history of this repository | stays: the release hashes are built from the history on purpose |

### Parked findings (M000, M18, M19, M21, M22), the harness-source items

| Finding | Status |
|---|---|
| refreshHooks cannot retire a hook (M000) | already fixed in 13 (RETIRED_HOOKS) |
| update lists factory as written when unchanged (M18) | stays: the release writes the shim each time a CLI changes; a shim of the project is named as kept since 46 |
| version parsing `abc` and `33.5` (M18) | stays: no live project has such a file; parked |
| the decision match needs each main word (M21) | stays: a looser match lists unrelated tickets; parked |
| C039 items B009, B011, B013, B014, B017 (M22) | stays: parked by C039 as their own tickets |

## Checks

- 2026-11-13 green: nice npm test (763 of 763, v47), node madhoob-harness/scripts/release.mjs --check
