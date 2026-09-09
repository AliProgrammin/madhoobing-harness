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
