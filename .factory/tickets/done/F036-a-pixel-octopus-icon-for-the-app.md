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
- [x] The chosen image becomes `resources/icon.png` (1024 square), `resources/icon.icns`, and the window icon, through the existing `scripts/make-icon.mjs` path or a replacement that takes a PNG.
- [x] The icon reads at 16, 32 and 128 pixels: checked by rendering those sizes side by side.
- [x] The packaged macOS app shows the new icon in the Dock and the Finder, checked by screenshot after `npm run dist` or an equivalent build. Checked on 2026-09-05: `npm run dist` built `Harness.app`, its `Contents/Resources/icon.icns` is byte-identical to the new icon, and Finder's rendering of it is `F036-packaged-icon.png`. The Dock itself could not be captured: this Mac runs Stage Manager with the Dock hidden. The Dock draws the same icns.

## Notes

The user's words: use the Codex CLI and its image generation, an icon that feels agentic and pixel-like, a character like the Claude Code mascot, something like an octopus with a similar vibe. `codex features list` on this machine says `image_generation` is stable and on. Candidates are generated in the session scratch folder first, never in the repo, and only the chosen one is copied in.

## Commits

- 2b96423 board: M7 goal and tickets F033-F036, C006 written from the user's answers
- 65f6f40 board: M7 approved, F033 F034 F036 C006 in progress
- ff5889f F036: the app icon is the pixel octopus the user chose

## Evidence

- 2026-09-05 .factory/artifacts/F036-icon-sizes.png - the icon at 16, 32, 64 and 128 px on light and dark (local only)
- 2026-09-05 .factory/artifacts/F036-packaged-icon.png - the packaged app bundle's icon.icns, rendered as Finder draws it (local only)

## Checks

- 2026-09-05 green: cd madhoobing-harness-ui && npm run dist - 14/14 packaged checks passed, cd madhoobing-harness-ui && npx vitest run, cmp dist/mac-arm64/Harness.app/Contents/Resources/icon.icns resources/icon.icns
