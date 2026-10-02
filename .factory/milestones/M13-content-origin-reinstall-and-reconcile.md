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
