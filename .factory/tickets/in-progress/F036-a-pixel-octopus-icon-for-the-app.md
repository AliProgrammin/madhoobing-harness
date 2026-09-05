---
id: F036
title: a pixel octopus icon for the app
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The app has a new icon: a pixel-art octopus with the character of an agentic mascot, chosen by the user from generated candidates.

## Done when

- [x] Four candidates are generated with the Codex CLI image tool and shown to the user on a page. The user picks one. Picked on 2026-09-05: candidate 1, the violet builder octopus with tools (`.lavish/m7/octopus-1.png`, source in the session scratch `icons/octopus-1.png`).
- [ ] The chosen image becomes `resources/icon.png` (1024 square), `resources/icon.icns`, and the window icon, through the existing `scripts/make-icon.mjs` path or a replacement that takes a PNG.
- [ ] The icon reads at 16, 32 and 128 pixels: checked by rendering those sizes side by side.
- [ ] The packaged macOS app shows the new icon in the Dock and the Finder, checked by screenshot after `npm run dist` or an equivalent build.

## Notes

The user's words: use the Codex CLI and its image generation, an icon that feels agentic and pixel-like, a character like the Claude Code mascot, something like an octopus with a similar vibe. `codex features list` on this machine says `image_generation` is stable and on. Candidates are generated in the session scratch folder first, never in the repo, and only the chosen one is copied in.

## Commits

- 2b96423 board: M7 goal and tickets F033-F036, C006 written from the user's answers

## Evidence

- 2026-09-05 .factory/artifacts/F036-icon-sizes.png - the icon at 16, 32, 64 and 128 px on light and dark (local only)
