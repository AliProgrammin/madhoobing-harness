---
id: F032
title: The bridge brings attached files down so the agent can see them
milestone: 
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A file a person attaches to an AIPICK ticket reaches the agent as a local file it can open.

## Done when

- [ ] On pickup the bridge lists the issue's attachments and downloads every READY one into
      `<checkout>/.factory/inbox/<KEY>/`, proved by a test.
- [ ] The typed prompt names each downloaded file by its path relative to the checkout, and tells
      the agent to read it, proved by a test on the typed line.
- [ ] A file attached later, on a reply comment, reaches the session the same way, proved by a test.
- [ ] A second poll cycle downloads nothing again, proved by a test that counts the Orbit calls.
- [ ] A PENDING attachment is skipped, proved by a test.
- [ ] A filename holding `../` or a path separator cannot write outside the folder, proved by a test.
- [ ] One failed download does not stop the pickup: the bridge logs the failure, comments the
      filename on the ticket, and types the rest, proved by a test.
- [ ] The download folder carries a `.gitignore` of `*`, so a person's files never enter git,
      proved by a test.
- [ ] The presigned url never reaches the log, the state file, or an Orbit comment, proved by a test.
- [ ] A re-route to another codebase downloads the files again into the new checkout, proved by a test.
- [ ] `node --test 'factory-bridge/test/*.test.mjs'` exits 0.
- [ ] `factory-bridge/README.md` records the folder, the skip rules, and the 25 MB Orbit cap.
- [ ] The change runs on the factory runner: the service restarts and one live poll exits 0.

## Notes

Orbit already carries what this needs. `attachment.list` returns id, filename, contentType, size
and status for one issue key. `attachment.url` mints a short-lived presigned GET for one
attachment id. Both need the scope `attachments:read`. Orbit caps a file at 25 MB and allows png,
jpeg, gif, webp, svg+xml, pdf and office formats
(`orbit/lib/attachments-core.ts:18-46`). No Orbit change is needed.

The presigned url is a secret. Fetch the bytes with it and drop it. Never log it and never save it.

A filename comes from a person, so treat it as untrusted input to the file system: take its base
name alone.

## Evidence

- 2026-09-05 .factory/artifacts/F032-attachment-proof.md - Tests 46 green, plus a live Orbit upload and download on the runner

## Commits

- 1817332 F032: The bridge brings attached files down so the agent can see them
- 966f13c F032: Record the test run and the live runner proof
- 0c7ad7f F032: Fix the nine defects the blind review found

## Checks

- 2026-09-05 green: node --test 'factory-bridge/test/*.test.mjs' - 46 pass, 0 fail
- 2026-09-05 green: node --check bridge.mjs on the runner - exit 0
- 2026-09-05 green: live: real Orbit attach, attachment.list, attachment.url, download - PROOF-OK, bytes match
- 2026-09-05 green: node --test 'factory-bridge/test/*.test.mjs' after the review fixes - 54 pass, 0 fail
