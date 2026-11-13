---
id: B070
title: The open defects of the harness review of 11 Nov and the parked findings are fixed
milestone: M22
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The defects that the review of 11 Nov and the later checks found in the harness source are fixed.

## Why

The plan of 12 Nov had a step 5 that was never started: the heavy-lock fix, the security gaps, the small bugs and the parked findings. The findings are in `.factory/artifacts/audit-2026-11-10/` (independent-review.md, cli.md, hooks.md, tests.md, update-rollout.md) and under `## Parked findings` in the milestone files (M000, M18, M19, M21, M22).

## Done when

- [ ] Each finding in those files that is about `madhoob-harness/` source and is still true on HEAD has a fix and a test that failed first, or a line in this ticket that says why it stays (with the user's decision that covers it).
- [ ] It includes: `memory add` prints 'index: 1 lines'; `next` writes no claim for an `ask`; the review port record is per project, so two projects can take one port; the heavy-check lock defect named in the audit; the security gaps named in the audit.
- [ ] A finding that is no longer true is listed as 'already fixed in version N'.
- [ ] The ticket has the full list: finding, source file, fixed / stays / already fixed.
- [ ] The full suite passes and `release.mjs --check` exits 0, as a new harness version.
