---
id: F024
title: The web app at phone width: panels and dock share the screen, and no VM path on the page
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: normal
---

## Goal

On a phone-sized window the web app is usable inside a project, and the page never shows a
path on the VM.

## Done when

- [ ] At 390x844 inside a project, the board, files, artifacts and browser panels are readable
      and the terminal dock does not cover them: the dock and the panels take turns (a tab or a
      toggle), and each one fills the width when shown. Nothing scrolls sideways on the home page
      or in a project; the New project dialog fits the width.
- [ ] At 1440x900 nothing changes from today.
- [ ] In web mode, the dashboard prints no folder under a project and the project header shows
      no "where it lives" path and no Copy button for it; the desktop app keeps both.
- [ ] `scripts/web-check.mjs` gains checks at 390x844: no horizontal overflow on the home page
      and in a project (`document.documentElement.scrollWidth <= innerWidth`), the board visible
      with the dock hidden, the dock visible with the board hidden, the New project dialog inside
      the viewport, and no VM path text anywhere on the page. Green and watched.
- [ ] `node scripts/e2e.mjs` and `node scripts/dock-check.mjs` still green for the desktop.

## Notes

Blind verification of M5 on 2026-09-04: at 390 wide the dock rendered 560px wide at x=0 over the
whole viewport, the panel behind it 0-30px wide; the New project dialog overflowed the right edge;
the home page scrolled sideways. The dashboard printed `/home/ubuntu/projects` under every project
and the header printed `WHERE IT LIVES /home/ubuntu/projects/factory-todo` with Copy. Evidence:
`.factory/artifacts/F023-06-phone*.png`, `F023-14-phone.png`, `F023-03.png`, `F023-04.png`.

## Checks

- 2026-09-04 green: npm run typecheck, npm test, npm run build, node scripts/web-check.mjs, node scripts/e2e.mjs, node scripts/dock-check.mjs

## Review, 2026-09-04 14:30

Read against the list by the orchestrator, with the phone screenshots open: under 720px a
project is one column with a `Terminal` switch at the strip's end; the board, files and dialog
fit 390px; the web dashboard and header print no path; `web-check` 77/77, `e2e` 25/25,
`dock-check` 14/14 as the agent recorded. Landscape at 844x390 keeps the desktop layout; parked.

## Commits

- eb89c68 board: M5 proof round 1, F024 and F025 filed and in progress
- 3b19dd9 F024: the web app at phone width - the panel and the dock take turns, and no VM path on the page
- d55254c board: F024 checks recorded
