---
id: M2
title: Agents can add and remove single labels on an issue (ORBIT-3)
requires: [F003, F004]
---

## Goal

An agent can add or remove a single label on an issue without overwriting the
other labels that a person or another agent set — no more read-modify-write
clobbering across `issue.update`.

## Ships when

- [ ] `issue.add_labels(key, labels[])` adds the given labels to an issue, keeping every existing label, and returns the issue with its labels after the change
- [ ] `issue.remove_labels(key, labels[])` removes the given labels from an issue, keeping every other label, and returns the issue with its labels after the change
- [ ] Adding a label that is already present, and removing a label that is not present, are both no-ops that succeed without changing the labels
- [ ] Two concurrent `add_labels` of two different labels on the same issue both land — both labels are kept
- [ ] Each label change is recorded in the audit log (issue.update action, `changed.labels`)
- [ ] Single source of truth: both are `defineAction`s in `lib/actions/defs/issues.ts` delegating to `server/issues.ts`; no bespoke API route; `npm run actions:check` passes
- [ ] Branch `orbit-2-labels` from `main`, only this change committed, branch pushed; local CLI transcript evidence under `.factory/artifacts/`

## Evidence

- 2026-09-03 .factory/artifacts/F003-F004-C002-labels-transcript.md - Independent verification of add/remove-labels actions: SHIP on all 5 criteria (incl. row-locked concurrency), plus the transcript artifact.
