---
id: B071
title: The Try it yourself panel reads the recipe file of version 45
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The Try it yourself panel shows the recipe and the feature map of `.factory/verify.md`, and falls back to the `# Try it yourself` section of `memory.md` for an old project.

## Done when

- [x] A project with a filled `verify.md` shows its recipe and its feature map in the panel. A unit test proves it.
- [x] A project with only the `# Try it yourself` section of `memory.md` shows that section. A unit test proves it.
- [x] When both have content, the panel shows `verify.md` and no line of the memory section. A unit test proves it.
- [x] A `verify.md` that is still the empty template counts as empty. A unit test proves it.
- [x] The empty state says in one line where the content comes from. (Checked by reading the code, not in the app.)
- [x] The file name in the panel header and its Edit button name the source file. Edit opens that file in the Files tab.
- [x] `scripts/handy-check.mjs` covers `verify.md` in the desktop app.
- [x] A screenshot of the panel with a `verify.md` source is at `.factory/artifacts/editor/try-it-verify-md.png`.
- [x] `npm run typecheck` and the vitest suite exit 0 in `madhoobing-harness-ui`.

## Steps

- [ ] Reproduce it as a user, end to end (not run: the cause was clear from the reader and the version 45 template)
- [x] Find the cause
- [x] Make the smallest fix
- [x] Add a test that failed before the fix
- [x] Use it as a user again
- [x] Revert what a wrong guess added

## Evidence

- 2026-11-13 .factory/artifacts/editor/try-it-verify-md.png - The panel with a verify.md source in the desktop app, from scripts/handy-check.mjs (local only)
- 2026-11-13 .factory/artifacts/B071-handy-check.log - handy-check.mjs: 20 of 21 pass; the one fail is the known red check (local only)

## Commits

- c757344 B071 The Try it yourself panel reads the recipe and feature map of verify.md
- 0a5ac2d B071 board: parked findings of 13 Nov

## Checks

- 2026-11-13 green: cd madhoobing-harness-ui && nice npm run typecheck, cd madhoobing-harness-ui && nice npx vitest run --minWorkers=1 --maxWorkers=4
