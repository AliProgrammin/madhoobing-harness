---
id: F039
title: Image paste and drop into the terminal
milestone: M8
blocked-by: []
waiting-on:
owner: agent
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

