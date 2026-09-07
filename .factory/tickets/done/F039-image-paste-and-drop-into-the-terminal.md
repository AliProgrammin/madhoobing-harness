---
id: F039
title: Image paste and drop into the terminal
milestone: M8
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An image pasted or dropped into the terminal reaches Claude Code: the file is saved in the project and its path is typed into the prompt.

## Done when

- [ ] A paste or a drop of an image on the terminal sends its bytes over the existing socket and saves it as .factory/artifacts/pasted/<date>-<n>.png in that project, under 10 MB, the path checked inside the project.
- [ ] The absolute path is typed into the prompt followed by a space, and Claude Code reads the image from it.
- [ ] It works in the web app and in the desktop app the same way, proved by a headless check for each.
- [ ] Proved end to end on the runner: a pasted screenshot, and Claude describes what is in it.

## Notes

Research 2026-09-07: t3code carries pasted images as base64 in its RPC, writes them under an attachments folder, and inlines them into the model message through its SDK adapter. Its terminal paste takes text only. Our terminal is a PTY, and Claude Code on a headless VM has no clipboard, so the path in the prompt is the working route.

## Commits

- ac5e2e5 board: M8 planned - B018, C012, F039, C011 waiting on the production branch
- 069b69e F039: an image pasted or dropped on the terminal is saved in the project and its path typed into the prompt
- 5a3960c board: F039 in review

## Checks

- 2026-09-07 green: cd madhoobing-harness-ui && npx vitest run - 87 passed, cd madhoobing-harness-ui && node scripts/paste-check.mjs - 3/3 passed, cd madhoobing-harness-ui && node scripts/web-check.mjs - 79/79 passed, cd madhoobing-harness-ui && npm run typecheck - exit 0
- 2026-09-07 green: runner: the orbit session described the image at .factory/artifacts/pasted/2026-09-07-1.png from its path

## Evidence

- 2026-09-07 .factory/artifacts/C012-orbit-setup.md - the runner's session reads a pasted image from its path
