---
id: C006
title: the app shows the user's credentials and Try it yourself for every project
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A person opens any project in the app and sees, in one strip, what they need to try it: the urls and accounts from memory.md, and the values from their own credentials.md, each clearly marked with where it comes from.

## Done when

- [x] The strip has two labelled groups with the file each comes from: `Try it yourself` from `.factory/memory.md` (committed) and `Credentials` from `.factory/credentials.md` (local, never committed). Each group has an `Edit` action that opens its file in the Files tab.
- [x] Every non-empty line of credentials.md shows, not only bullet lines. A `key: value` line splits into label and value.
- [x] Values in the Credentials group are masked by default. One control reveals them, and Copy always copies the real value. Verified in the running app with a scratch credentials.md.
- [x] The strip appears for every project. When both files have nothing to show, it says where to put a url and where to put a password, and offers to create credentials.md.
- [x] The agent side is unchanged: no harness code and no agent reads credentials.md. The app reads it in the main process only to show it to the person at the keyboard.
- [x] `npx vitest run` green.

## Notes

The user's words, on the plan review of 2026-09-05: "dw about it" for the password manager; "we need to leverage the credentials.md better such that I can see the credentials, and this one which is try it yourself should happen for projects, I'm not sure is it from memory.md or credentials.md". Today `readHandy` in `src/core/factory.ts` already merges memory.md's `Try it yourself` bullets with credentials.md bullets into one panel (`HandyPanel` in `Workspace.tsx`), tagging the local ones with a small `local` chip and no masking. Only bullet lines are read, so a credentials.md written as plain lines shows nothing, and the one panel does not say which file a row came from. The password manager options researched before the review (persistent sign-in, Bitwarden through electron-chrome-extensions, Bitwarden CLI) are dropped; the app browser already runs on a persistent partition.

## Commits

- 2b96423 board: M7 goal and tickets F033-F036, C006 written from the user's answers
- a4a9133 board: M7 answers - icon 1, grid/list toggle, C006 rescoped to visible credentials, C007 memory research
- 65f6f40 board: M7 approved, F033 F034 F036 C006 in progress
- 6625794 C006: the strip shows Try it yourself and Credentials as two groups, values masked
- 8e93684 C006: strip header buttons stay on one line, and handy-check reads the two groups
- 908889c C006: the file name in the strip header shortens instead of pushing the buttons

## Checks

- 2026-09-05 green: cd madhoobing-harness-ui && npx vitest run, cd madhoobing-harness-ui && npm run typecheck, node scripts/handy-check.mjs

## Evidence

- 2026-09-05 .factory/artifacts/C006-strip-empty.png (local only)
- 2026-09-05 .factory/artifacts/C006-strip-masked.png (local only)
- 2026-09-05 .factory/artifacts/C006-strip-revealed.png (local only)
