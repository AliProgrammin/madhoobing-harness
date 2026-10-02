---
id: B047
title: Project files and previews on a separate content origin
milestone: M13
blocked-by: []
waiting-on:
owner: agent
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
