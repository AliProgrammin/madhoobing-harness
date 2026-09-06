---
id: B013
title: Paste and Cut show disabled outside a field, not hidden
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The browser tab's right-click menu keeps one shape: Paste and Cut are always listed, and they are disabled outside a field.

## Done when

- [x] The menu on a plain page lists Copy, Paste, Cut and Select All, with Paste and Cut disabled. In a field they are enabled when the host says they can act. Proved by `test/menu.test.ts`.
- [x] `npx vitest run` green.

## Notes

Found by the blind verification of M7 on 2026-09-06 (`.factory/artifacts/verify-M7.md`, F035 line 2): F035 said items that do not apply are disabled, and the built menu hid Paste and Cut outside a field instead.

## Checks

- 2026-09-06 green: cd madhoobing-harness-ui && npx vitest run - 64 pass, cd madhoobing-harness-ui && npm run typecheck

## Commits

- 904c923 B013: Paste and Cut stay listed and disabled outside a field, so the menu keeps one shape
