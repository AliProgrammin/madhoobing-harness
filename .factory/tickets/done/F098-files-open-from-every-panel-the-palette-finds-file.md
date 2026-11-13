---
id: F098
title: Files open from every panel, the palette finds files, and the Lavish panel leaves the app
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A file opens in the editor from every place that names one. The old Lavish panel is gone.

## Why

Board, Artifacts and Source Control do not open files in the editor, and the palette finds no files. The app still has the Lavish panel, and plans now open in Plannotator (D146).

## Done when

- [ ] A file path in the Board (ticket files, evidence), in Artifacts and in Source Control opens that file in the Files editor, at the line when one is known.
- [ ] The command palette finds files of the project by name and opens them. 'Run a command' on the empty editor screen opens the palette.
- [ ] A file that is created, renamed or deleted on disk shows in the file tree within 2 seconds, with no reopen of the project.
- [ ] A refusal or an error in the shared toast shows a warning mark, not a check mark.
- [ ] The Lavish panel, its menu entries, its IPC channels and its tests are removed. A plan or an explanation opens through the Plannotator review in the app browser. No dead code of Lavish stays (prove it with a search).
- [ ] `scripts/editor-check.mjs` and `scripts/e2e.mjs` prove each line in desktop and web mode.
- [ ] `npm run typecheck`, the unit tests, `editor-check.mjs` and `e2e.mjs` exit 0.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- 179e4c8 F097 F098 Editor: Problems and Output panel from the project checks; files open from every panel; palette finds files; live file tree; warning toast; Lavish panel removed
- 97fb47d F097 F098 board: to in-review, checks recorded

## Checks

- 2026-11-13 green: npm run typecheck (exit 0); npx vitest run (34 files, 209 tests, exit 0); node scripts/editor-check.mjs (174 checks, desktop and web, exit 0); node scripts/e2e.mjs (25/25, exit 0)
