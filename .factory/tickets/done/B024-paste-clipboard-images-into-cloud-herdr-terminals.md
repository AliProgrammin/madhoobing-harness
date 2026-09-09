---
id: B024
title: Paste clipboard images into cloud Herdr terminals
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

A user can paste a PNG, JPEG, GIF, or WebP image into a Herdr terminal in the cloud Harness.

## Done when

- [x] A real browser clipboard image is saved under the selected project's `.factory/artifacts/pasted` folder.
- [x] The terminal prompt receives the saved image path once and retains normal text paste behavior.
- [x] The cloud Harness runs the corrected build, and a browser check passes against the deployed site.

## Notes

Reproduce the failure through the browser clipboard before the source change.
Preserve desktop image paste and drop behavior.
The live failure used a real browser clipboard image on the Orbit terminal.
Xterm stopped the target paste event before the old bubble handler received it.
The cloud checkout stays on its existing source snapshot. Only the paste listener changed.
The web assets were rebuilt without a service restart, so login and Herdr processes stayed active.

## Checks

- 2026-09-09 green: npm run typecheck: exit 0, npm run build: exit 0, node scripts/paste-check.mjs: exit 0, 3 of 3, npm test: exit 0, 14 files and 87 tests, node scripts/web-check.mjs: exit 0, 79 of 79 and no console errors, Live cloud browser paste: 70-byte PNG saved and path typed once; text paste retained, Independent review: PASS

## Evidence

- 2026-09-09 .factory/artifacts/B024-cloud-proof.md - Live cloud failure, deployment, image paste, and text paste proof
- 2026-09-09 .factory/artifacts/verify-B024.md

## Commits

- cdf6859 B024: capture image paste before xterm stops the event
- 7000aa8 B024: record live cloud paste verification
