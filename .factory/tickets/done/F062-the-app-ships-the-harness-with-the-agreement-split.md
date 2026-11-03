---
id: F062
title: The app ships the harness with the agreement split and red-team-review
milestone: M15
blocked-by: [F059, F060, F061]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The installed Harness app creates and updates projects with the M15 harness.

## Done when

- [x] `npm run embed` in `madhoobing-harness-ui` copies the new template, and `node scripts/skills-check.mjs` and `node scripts/update-check.mjs` pass.
- [x] A project created from the app has `.factory/project.md` and the `red-team-review` skill.

## Notes

Use the `app-harness-bundle` skill. Do not reinstall or close the user's app without the user's go (D114). `npm run check` is red before this work: 5 dock checks fail on main (seen in B055).

## Checks

- 2026-11-03 green: npm run embed, then diff -rq of bin and templates: no difference, node scripts/skills-check.mjs: 23/23 passed, node scripts/update-check.mjs: 40/40 passed, npx vitest run: 168 passed, bundled CLI create: project.md, red-team-review, reviewer agent and .agents/skills link present, version 26

## Commits

- 8f99cd8 F062 The app ships harness version 26
- 611b453 F062 board: in review
- 30189a2 F062 Record the M15 harness verification receipt
