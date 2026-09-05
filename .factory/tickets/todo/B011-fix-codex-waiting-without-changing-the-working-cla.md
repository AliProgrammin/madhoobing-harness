---
id: B011
title: Fix Codex waiting without changing the working Claude flow
milestone:
blocked-by: [C005, F002]
waiting-on:
owner: agent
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

Recorded for implementation. No runtime behavior was changed by this memory update. B010's earlier broad wording is historical, not the current approved scope.
