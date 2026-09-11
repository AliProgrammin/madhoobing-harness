---
id: F043
title: Filter the board by milestone and read its purpose
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

The user can focus the board on a milestone and read what it delivers.

## Done when

- [x] A milestone selector shows IDs and titles, All milestones, and No milestone.
- [x] The selection filters every column and its count, including Done, without changing tickets or agent work.
- [x] The selected milestone exposes its full description in a readable expandable section.
- [x] Legacy files, missing milestone files, and empty descriptions show useful fallback text.
- [x] Each project retains its own selection when the user changes tabs or projects.
- [x] Type checks, tests, builds, and a browser check pass.

## Notes

Use existing colors and type. Add a compact filter row above the board and an expandable description below it.
Read the body from existing milestone files through the shared core used by Electron and the web server.
No named scopes, session filters, ticket migrations, cloud deployment, or running app replacement.

## Checks

- 2026-09-11 green: npm run typecheck (UI): exit 0, npm test (UI): 93 pass, npm run build (UI): exit 0, npm run check:milestones (UI): exit 0, git diff --check: exit 0

## Commits

- 5e4c9ce F043 Filter the board by milestone and show its description

## Evidence

- 2026-09-11 .factory/artifacts/F043-checks.md
- 2026-09-11 .factory/artifacts/F043-milestone-desktop.png (local only)
- 2026-09-11 .factory/artifacts/F043-milestone-narrow.png (local only)
- 2026-09-11 .factory/artifacts/verify-F043.md
