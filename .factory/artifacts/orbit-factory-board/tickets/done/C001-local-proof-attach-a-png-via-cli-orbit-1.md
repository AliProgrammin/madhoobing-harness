---
id: C001
title: Local proof: attach a png via CLI (ORBIT-1)
milestone: M1
blocked-by: [F001, F002]
waiting-on:
owner: agent
---

## Goal

A saved CLI transcript proves that attaching a png to a local issue works end
to end, exactly as ORBIT-1 asks for evidence.

## Done when

- [ ] A local Orbit server runs (db + minio up, Next dev server on localhost:3000)
- [ ] A real png exists to attach
- [ ] The CLI, pointed at localhost:3000, runs `orbit attachment.create --key <issue-key> --file <png>` and it exits 0
- [ ] The transcript is saved under .factory/artifacts with the ticket id in the filename, e.g. ORBIT-1-attach-png.txt
- [ ] The transcript shows the attachment id, the PUT succeeding, and confirmation to READY
- [ ] `orbit attachment.list --issue-key <issue-key>` in the transcript shows the new file

## Notes

Evidence for ORBIT-1. Depends on F001 and F002. The transcript is the proof a
human opens; keep it readable and under one file.

## Checks

- 2026-09-03 green: .factory/artifacts/ORBIT-1-attach-png.txt (live local proof)

## Commits

- dd96856 fix(cli): send SSE header on presigned PUT (F002, ORBIT-1)
