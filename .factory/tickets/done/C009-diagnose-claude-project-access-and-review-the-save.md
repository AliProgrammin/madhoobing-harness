---
id: C009
title: Diagnose Claude project access and review the saved staging work
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0774a-ffff-7d32-acf1-b08bdabc57a6
---

## Goal

Identify the app responsible for Claude file access, repair the invalid Harness package signature, and record the saved staging work.

## Done when

- [x] The report separates current file access from the old failure and names the responsible app from macOS logs.
- [x] A rebuilt Harness package passes strict code-signature verification with the Harness identifier.
- [x] The package check rejects an invalid signature and closes only the app it starts.
- [x] The report names the latest staging fixes, remaining B129 defects, and Batelco requirements.
- [x] Any required user permission or session restart is recorded without claiming a verified recovery.

## Notes

## Checks

- 2026-09-06 green: UI: npm run build, UI: npm run typecheck, UI: npx electron-builder --mac --dir, UI: codesign --verify --deep --strict dist/mac-arm64/Harness.app, UI: npm run check:packaged - 14 passed, UI: npm test - 68 passed, git diff --check

The rebuilt app and checks are complete. B015 records the runtime restart that needs the user. The installed app remains unchanged. Root reviewed the source and evidence against every Done when line.

## Commits

- 70a837d C009: sign the Mac package and diagnose Claude access

## Evidence

- 2026-09-06 .factory/artifacts/C009-access-review.md
- 2026-09-06 .factory/artifacts/C009-herdr-browser-failure.txt
- 2026-09-06 .factory/artifacts/C009-herdr-file-access.txt
- 2026-09-06 .factory/artifacts/C009-tcc-attribution.txt
