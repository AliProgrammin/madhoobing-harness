---
id: B033
title: The web app cannot be driven by a project file
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A project HTML or SVG file cannot act as the Harness web app.

## Done when

- [ ] `/files/...` serves HTML and SVG with `Content-Security-Policy: sandbox allow-scripts` (no same origin), proved by a test (audit S1).
- [ ] A page under `/files` cannot open `/ws`, proved by a test.
- [ ] Evidence markdown goes through the sanitizer, proved by a test (S2).
- [ ] `projects:create` refuses a name with `/` or `..` (S13), proved by a test.
- [ ] Screenshots show that existing HTML artifacts still render the same.

## Notes

Risk: high (security). Blind verification on its own. Files under `madhoobing-harness-ui/src`.

## Commits

- e57fe45 B033: a project file cannot act as the web app
- babc224 M12 Park B033 trade-offs
- 4f6642c board: B033 to in-review, B034 to in-review

## Evidence

- 2026-10-01 .factory/artifacts/B033-artifact-tab-after.png (local only)
- 2026-10-01 .factory/artifacts/B033-artifact-tab-before.png (local only)
- 2026-10-01 .factory/artifacts/B033-plan-after.png (local only)
- 2026-10-01 .factory/artifacts/B033-plan-before.png (local only)
- 2026-10-01 .factory/artifacts/B033-probe-after.png (local only)
- 2026-10-01 .factory/artifacts/B033-probe-before.png (local only)
- 2026-10-01 .factory/artifacts/B033-evidence-md-board.png (local only)
- 2026-10-01 .factory/artifacts/B033-evil-html-in-app-frame.png (local only)
- 2026-10-01 .factory/artifacts/B033-evil-html-toplevel.png (local only)
- 2026-10-01 .factory/artifacts/B033-evil-svg-toplevel.png (local only)
- 2026-10-01 .factory/artifacts/B033-M12-plan-sandboxed.png (local only)
- 2026-10-01 .factory/artifacts/B033-relative-assets.png (local only)
- 2026-10-01 .factory/artifacts/verify-B033-B034.md
