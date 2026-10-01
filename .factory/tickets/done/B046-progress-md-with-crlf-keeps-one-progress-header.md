---
id: B046
title: progress.md with CRLF keeps one Progress header
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

`report` and `goal done` keep one `# Progress` header in a CRLF or CR `progress.md`.

## Done when

- [ ] Test: two reports on a CRLF and a CR `progress.md` leave one header and all text (verify-M12 4-A).

## Notes

From the M12 blind verification (`.factory/artifacts/verify-M12.md`), proof round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- ca556de M12 File B042-B046 from the milestone blind verification
- 4410eaa B046 report and goal done keep one Progress header in a CRLF or CR progress.md
