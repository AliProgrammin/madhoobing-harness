---
id: M13
title: Content origin, reinstall and reconcile
requires: []
---

## Goal

Project pages cannot drive the web app and still load their own files, the installed Harness app runs version 21, and every harness project on this machine runs version 21. Decisions: D111, D112.

## Ships when

- [ ] A page under `/files` or `/preview` cannot open the app's `/ws`, and a page's relative images and CSS load, proved by tests and a screenshot.
- [ ] `factory update` gives no false durability warning for a negation rule in `.gitignore`.
- [ ] `/Applications/Harness.app` matches a fresh build of the current source and opens every registered project.
- [ ] Every harness project on this machine reports version 21, with the user's own uncommitted work untouched.

## Parked findings
- verify-B047 finding 3: cookies do not separate ports, so a dev server opened directly on 127.0.0.1 receives the app's session cookie. A client with no Origin header and that cookie can open `/ws`. Only a local process can do that.
- verify-B047 finding 6: the app can load inside its own Browser tab frame. No way to drive it was found.
- verify-B047 finding 8: `e2e.mjs`, `evidence-check.mjs` and `web-check.mjs` leave herdr server processes running.
- B047 remote setup: the runner behind CloudFront needs a second distribution, a security group rule and `--content-origin` before project pages load there. External state: not changed.

Proof rounds: B047 - 1 (fixes in B050).

## Evidence

- 2026-10-02 .factory/artifacts/verify-M13.json - full checks at the M13 end
- 2026-10-02 .factory/artifacts/verify-B047.md - blind verification of the content origin, fixed in B050
