---
id: F002
title: CLI: orbit attachment.create --key X --file path (ORBIT-1)
milestone: M1
blocked-by: [F001]
waiting-on:
owner: agent
---

## Goal

Any agent can attach a local file to an issue from a shell, end to end, with
one CLI command.

## Done when

- [ ] `orbit attachment.create --key ENG-12 --file ./shot.png` reads the local file, derives filename, contentType and size, calls attachment.create, PUTs the bytes to the returned uploadUrl, and calls attachment.confirm
- [ ] The result is a READY attachment on the issue, proved by `orbit attachment.list --issue-key ENG-12`
- [ ] The CLI rejects a file whose content type is not allowed, with a clear error
- [ ] The CLI rejects a file over 50 MB, with a clear error
- [ ] A missing or unreadable --file path fails with a clear error
- [ ] Calling attachment.create without --file still returns only { attachmentId, uploadUrl } (step 1), unchanged for custom flows
- [ ] typecheck, lint and next build are green; any CLI tests that exist pass

## Notes

Part of ORBIT-1. Depends on F001. The generic CLI only does JSON payloads; this
adds a special case for a local file so the byte PUT happens from the shell
without a browser.

## Checks

- 2026-09-03 green: npm run lint, npm run cli:pack, node --check cli/bin/orbit.mjs
- 2026-09-03 green: live probes: disallowed type .xyz rejected (exit 1); missing --file path rejected (exit 1); 51MB file rejected 'File exceeds the 50 MB limit.' (exit 1)

## Commits

- b804f5a feat(cli): orbit attachment.create --key X --file path (F002, ORBIT-1)
- dd96856 fix(cli): send SSE header on presigned PUT (F002, ORBIT-1)
