---
id: F014
title: ORBIT-5: CLI transcript (move in/out of both statuses) + board screenshot with the two columns
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Local-run evidence, saved under `.factory/artifacts/` with the ticket id in the filename: a CLI transcript of an agent moving an issue into and out of both waiting statuses, and a board screenshot showing the two columns. Does not block M4.

## Done when

- [ ] A CLI transcript file `.factory/artifacts/F014-*.md` shows, on a local run (`http://localhost:3200`, built server, PAT), `issue.move --status WAITING_ON_REQUESTER` → verify → `issue.move --status WAITING_ON_ADMIN` → verify → move back out of both, with real outputs.
- [ ] The transcript shows both waiting moves succeed.
- [ ] A board screenshot `.factory/artifacts/F014-board-*.png` shows the kanban board with both columns present after IN_PROGRESS, styled like the others. (If the board cannot be screenshotted headlessly, the query-grouping assertion in F013 is the fallback evidence.)
- [ ] Move F014 to `done`.

## Notes

- Local run pattern from ORBIT-4 F009: production build `PORT=3200 npm run start`, mint a local PAT (global admin, `issues:read`+`issues:write`), drive `node cli/bin/orbit.mjs` with `ORBIT_URL=http://localhost:3200 ORBIT_TOKEN=...`.

## Evidence

- 2026-09-03 .factory/artifacts/F014-orbit5-board-waiting-columns-full.png (local only)
- 2026-09-03 .factory/artifacts/F014-orbit5-board-waiting-columns.png (local only)
- 2026-09-03 .factory/artifacts/F014-orbit5-waiting-transcript.md
