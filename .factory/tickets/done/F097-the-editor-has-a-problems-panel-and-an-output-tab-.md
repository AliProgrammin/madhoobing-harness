---
id: F097
title: The editor has a Problems panel and an Output tab from the project checks
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The editor shows the problems of the project and the output of its checks.

## Why

The approved mock (`.factory/artifacts/design/editor-a-changes.html`) has a Problems / Output panel. It was left out of the first build.

## Done when

- [ ] The Problems panel lists file, line and message from the check commands of the project (the `## Checks` section of `.factory/project.md`, and the type check and lint scripts of `package.json` when the section is empty). A button runs them. A click on a problem opens the file at the line.
- [ ] The parser reads the common formats: `file:line:col: message` (tsc, eslint unix, go vet, ruff, mypy). A line it cannot read stays in Output only. Unit tests cover each format.
- [ ] The Output tab shows the full text of the last run, with the command and its exit code.
- [ ] A check runs under `nice`, one at a time, with a stop button and a timeout. It never runs by itself when a project opens.
- [ ] It works in desktop and web mode, and `scripts/editor-check.mjs` proves it in both.
- [ ] The panel matches the mock in the places it shows.
- [ ] `npm run typecheck`, the unit tests, `editor-check.mjs` and `e2e.mjs` exit 0.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- 179e4c8 F097 F098 Editor: Problems and Output panel from the project checks; files open from every panel; palette finds files; live file tree; warning toast; Lavish panel removed
- 97fb47d F097 F098 board: to in-review, checks recorded

## Checks

- 2026-11-13 green: npm run typecheck (exit 0); npx vitest run (34 files, 209 tests, exit 0); node scripts/editor-check.mjs (174 checks, desktop and web, exit 0); node scripts/e2e.mjs (25/25, exit 0)
