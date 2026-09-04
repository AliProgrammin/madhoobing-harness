---
id: M1
title: Agent can attach a file to an issue (ORBIT-1)
requires: [F001, F002, C001]
---

## Goal

An external agent can attach a file to an issue, exactly like the UI upload does.

## Ships when

- [ ] attachment.create and attachment.confirm are agent actions (defined once in lib/actions/defs/attachments.ts), delegating to server/attachments.ts and lib/attachments-core.ts
- [ ] The allowed file types include png, jpg, webm, mp4, md, txt, log and pdf, and the size cap is 50 MB
- [ ] `orbit attachment.create --key X --file path` attaches a file from a shell, end to end
- [ ] Every declared check is green: typecheck, lint, actions:check, unit, integration, next build
- [ ] A CLI transcript of attaching a png to an issue on a local run, saved under .factory/artifacts with the ticket id in the filename
- [ ] No bespoke API route added; the branch is orbit-1-attachments and it is pushed

## Verification

Proof rounds: 1

Blind verification (independent subagent, requirements-only) checked all 8
acceptance criteria against the code and committed evidence on branch
orbit-1-attachments. All PASS; no Done-when breakers. Live local proof
..factory/artifacts/ORBIT-1-attach-png.txt shows a png attach to issue COM-1
finishing READY, with the download url round-tripping the original bytes, and
negative CLI probes (disallowed type, over 50 MB, missing file) each rejected
with a clear error and non-zero exit.
