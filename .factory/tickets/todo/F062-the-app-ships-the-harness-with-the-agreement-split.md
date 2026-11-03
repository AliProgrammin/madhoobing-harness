---
id: F062
title: The app ships the harness with the agreement split and red-team-review
milestone: M15
blocked-by: [F059, F060, F061]
waiting-on:
owner: agent
---

## Goal

The installed Harness app creates and updates projects with the M15 harness.

## Done when

- [ ] `npm run embed` in `madhoobing-harness-ui` copies the new template, and `node scripts/skills-check.mjs` and `node scripts/update-check.mjs` pass.
- [ ] A project created from the app has `.factory/project.md` and the `red-team-review` skill.

## Notes

Use the `app-harness-bundle` skill. Do not reinstall or close the user's app without the user's go (D114). `npm run check` is red before this work: 5 dock checks fail on main (seen in B055).

