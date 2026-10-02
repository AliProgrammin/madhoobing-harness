---
id: B050
title: A preview page cannot read project files, and no project page can sign the user out
milestone: M13
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A dev-server page in the preview cannot read any project file, a project page can read at most its own project, and no project or preview page can sign the user out.

## Done when

- [ ] Previews are served from their own origin, separate from `/files`. A page in the preview cannot read `/files` of any project, proved in headless Chromium (verify-B047 finding 1).
- [ ] A `/files` token opens one project only. A token from project A gets 403 on project B, proved by a test (finding 2).
- [ ] `/files` never serves `.factory/credentials.md` or anything under `.git/`, proved by a test.
- [ ] The preview proxy drops a `Set-Cookie` that names the app's session or preview cookie, proved by a test (finding 4).
- [ ] `/logout` refuses a request whose Origin is not the app origin, proved by a test (finding 5).
- [ ] Content and preview responses send `Cache-Control: no-store` (finding 7).
- [ ] `npm run typecheck`, `npx vitest run` and `node scripts/web-check.mjs` pass in `madhoobing-harness-ui`.

## Notes

From the blind verification of B047 (`.factory/artifacts/verify-B047.md`), proof round 1. Findings 3, 6 and 8 are parked in the M13 file.

## Checks

- 2026-10-02 green: npm run typecheck, npx vitest run (24 files, 132 tests), node scripts/web-check.mjs (87/87)

## Commits

- 616aa43 M13 File B050 from the B047 blind verification
- 6d32334 B050 Serve previews from their own origin and scope file tokens to one project
