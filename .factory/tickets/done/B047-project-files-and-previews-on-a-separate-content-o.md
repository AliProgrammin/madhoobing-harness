---
id: B047
title: Project files and previews on a separate content origin
milestone: M13
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A project page served by the web app cannot drive the app, and it still loads its own images, CSS and scripts.

## Done when

- [ ] The web server serves `/files/...` and `/preview/<port>/...` on a second port (a separate origin), with an unguessable token in the path, and no login cookie is needed there.
- [ ] A page on the content origin cannot open `/ws` on the app origin, and a request with the token missing or wrong gets 403, proved by tests.
- [ ] A dev-server page through the preview cannot open `/ws`, proved by a test (audit S8, verify-M12 5-A).
- [ ] An HTML page with a relative image and CSS file renders them, proved by a test and a before/after screenshot named `B047-*.png`.
- [ ] The app's Files, Artifacts, Board evidence and Browser tabs open pages through the content origin, and the desktop app still works.
- [ ] `npm run typecheck` and `npx vitest run` in `madhoobing-harness-ui` pass.

## Notes

Decision D111. Replaces the sandbox-only fix from B033. Risk: high (security).

## Commits

- 6c3df9d B047 Serve project files and previews from a separate content origin
- d2ebd45 board: B047 to in-review
- 616aa43 M13 File B050 from the B047 blind verification

## Checks

- 2026-10-02 green: npm run typecheck, npx vitest run (24 files, 124 tests)

## Evidence

- 2026-10-02 .factory/artifacts/B047-after-app-browser-tab.png (local only)
- 2026-10-02 .factory/artifacts/B047-after-files-relative-assets.png (local only)
- 2026-10-02 .factory/artifacts/B047-after-preview-ws-refused.png (local only)
- 2026-10-02 .factory/artifacts/B047-before-files-relative-assets.png (local only)
- 2026-10-02 .factory/artifacts/B047-before-preview-opens-ws.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-artifacts-tab.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-board-evidence.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-browser-tab.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-direct-page.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-files-tab.png (local only)
- 2026-10-02 .factory/artifacts/B047-verify-preview-reads-credentials.png (local only)
- 2026-10-02 .factory/artifacts/verify-B047.md
