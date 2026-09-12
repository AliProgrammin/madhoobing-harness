---
id: B020
title: New project terminals open in the project folder
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

New terminals in a project open in its folder, including after a home workspace was restored.

## Done when

- [x] Opening a project selects or creates its workspace in its own named session.
- [x] A new tab from that workspace starts in the project folder, proved against a live server.
- [x] Reattaching reuses the project workspace and keeps existing panes alive.
- [x] The signed replacement app opens and passes the package checks.

## Notes

Reproduced in the installed app: the new tab w2:t4 in Agentic-lab opened in /Users/alihussain. The active workspace was named ~. Closed only that probe tab.
The terminal client sets cwd but blindly attaches to the server's restored workspace. Bind the dock to a project workspace on its own socket. Preserve all user panes and shared servers.

## Checks

- 2026-09-08 green: npm run build - exit 0, npm run typecheck - exit 0, npm test - exit 0, 87/87, node scripts/dock-check.mjs - exit 0, 20/20 within check, npm exec electron-builder -- --mac - exit 0, npm run check:signing - exit 0, npm run check:packaged - exit 0, 14/14, node scripts/evidence-check.mjs - exit 0, 16/16, node scripts/source-control-check.mjs - exit 0, 15 checks, node scripts/context-menu-check.mjs - exit 0, 2/2, node scripts/paste-check.mjs - exit 0, 3/3, node scripts/web-check.mjs - exit 0, 79/79, codesign --verify --deep --strict /Applications/Harness.app - exit 0, git diff --check - exit 0

## Commits

- ffa788d B020: Open project terminals in their own workspace

## Evidence

- 2026-09-08 .factory/artifacts/verify-B020.md
