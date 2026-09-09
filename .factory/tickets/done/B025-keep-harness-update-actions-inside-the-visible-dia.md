---
id: B025
title: Keep harness update actions inside the visible dialog
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

A user can inspect or apply a harness update when many release notes fill the dialog.

## Done when

- [x] The real update flow from version 1 to the current version keeps its action buttons visible and clickable.
- [x] The dialog fits a small viewport and its long content scrolls.
- [x] The existing update browser check and typecheck pass.

## Notes

The M9 full app check failed at scripts/update-check.mjs:92. Playwright reports that See what changes first is outside the viewport. This blocks the approved cloud update experience.

## Checks

- 2026-09-09 green: npm run build - exit 0, npm run typecheck - exit 0, node scripts/update-check.mjs - exit 0, 40/40

## Evidence

- 2026-09-09 .factory/artifacts/B025-update-dialog.md - The real small-view dialog before and after proof
- 2026-09-09 .factory/artifacts/B025-update-after.json
- 2026-09-09 .factory/artifacts/B025-update-after.png (local only)
- 2026-09-09 .factory/artifacts/B025-update-before.png (local only)
- 2026-09-09 .factory/artifacts/B025-update-check.txt
- 2026-09-09 .factory/artifacts/B025-update-done.png (local only)
- 2026-09-09 .factory/artifacts/B025-update-failed.png (local only)
- 2026-09-09 .factory/artifacts/B025-update-plan.png (local only)
- 2026-09-09 .factory/artifacts/B025-update-repro.mjs
- 2026-09-09 .factory/artifacts/B025-update-small.png (local only)

## Commits

- 448ff8c B025: keep harness update actions visible
- 29d278f B025 record the update dialog proof
