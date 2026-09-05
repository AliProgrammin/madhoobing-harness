---
id: B011
title: Fix Codex waiting without changing the working Claude flow
milestone:
blocked-by: [C005, F002]
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

Fix the reported Codex early stop while its own child or render is running. Preserve Claude Code's working behavior. Read the relevant memory decisions before implementation.

## Done when

- [ ] The original Claude-specific hook messages and wait flow changed by B010 are restored without reverting unrelated fixes. Claude regression checks pass.
- [ ] Shared AGENTS.md holds common completion rules. Claude-specific notification guidance stays in its own instructions. Codex uses its available native wait/result tools and does not finish on a wait timeout.
- [ ] The installed Codex host and the affected project are identified. Existing continuation support is checked before adding any adapter; instructions are not reported as enforcement.
- [ ] A Codex run with only a child job left waits, collects its result, and finishes review without a user continue message. A wait timeout, a real credential blocker, and explicit user stop are also checked.
- [ ] New project templates, generated copies, and the identified affected project receive the verified fix without overwriting user edits. A fresh session loads the right rules.
- [ ] The final report distinguishes source changes, deployed behavior, and anything not proved. Checks and commits are recorded.

## Plan

The combined audit and proposed sequence are in `.factory/artifacts/harness-plan-2026-09-05.md`.
They reuse B001 and M1 instead of creating a second host-adapter effort. Codex 0.153.4 reports
hooks enabled; this is capability evidence, not proof that this project's adapter is installed.

The user accepted a Codex-specific correction and asked that memory prevent collisions with behavior that already works. First check the current preservation decisions and the 2026-09-01 thin-adapter decision. Compare Claude against the pre-B010 baseline. Restore only the unnecessary host-specific changes. Verify Codex's supported mechanisms, implement the smallest correction, and prove both the failing case and the working Claude case. Do not change Orbit, cloud configuration, or unrelated projects as part of this record-only step.

## Status

Closed on 2026-09-05 with F001, F002 and C005.

Source changes: the Claude adapter says the background note in Claude's own terms ("its report is
the wake-up"), and the engine's note names no host. The agreement keeps the common completion
rule; host mechanisms live in the adapters. Codex gets its own Stop hook adapter (F002).

Deployed behavior, proved live on codex-cli 0.153.4 in scratch projects: a premature stop is
blocked and Codex does the work (F002-codex-live-continues.txt); a child job is spawned, waited
on, collected and its ticket closed in one turn (B011-codex-child-job.txt); a real credential
need is recorded with `ticket wait` and the stop stands (B011-codex-credential-wait.txt);
`./factory pause` wins (F002-codex-live-pause.txt); the budget of 6 ends a stalled loop
(F002-codex-live-budget.txt).

Not proved: a wait timeout on a Codex child (no run exceeded a wait in these proofs). Not
applied: the user's own projects were not updated, at the user's request on 2026-09-05; they
receive the fix through `factory update` when the user runs it.

## Commits

- 9a0b053 B011: Record Codex scope and preserve the working Claude flow
- 3bfc718 board: the work-loop repair goal - C005 filed, B001 and F001 criteria updated, C001 and B011 re-ordered
- 650fec9 B011: Codex waits, and Claude keeps its own words

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test

## Evidence

- 2026-09-05 .factory/artifacts/B011-codex-child-job.txt
- 2026-09-05 .factory/artifacts/B011-codex-credential-wait.txt
