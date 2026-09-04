---
id: C002
title: Local CLI transcript of add/remove label under .factory/artifacts (ORBIT-3)
milestone: M2
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A saved transcript proves an agent attached and removed a label on a live local
run, using the new actions, end to end.

## Done when

- [ ] A transcript file exists under `.factory/artifacts/` with this ticket id in the name (e.g. `C002-labels.txt`)
- [ ] The transcript shows `issue.add_labels` adding a label and `issue.remove_labels` removing one on a real local issue, each returning the issue with its labels after the change
- [ ] The labels on the issue reflect the changes after each call
- [ ] The transcript is attached as evidence to C002

## Notes

Runs against the local dev DB/MinIO like the ORBIT-1 attachments proof. Tokens/
workflows follow the ORBIT-1 conventions (a local PAT minted against the local
DB when MFA blocks browser minting).

## Evidence

- 2026-09-03 .factory/artifacts/F003-F004-C002-labels-transcript.md
