---
id: M20
title: The Files editor follows mock A, with change tracking
requires: [F087, F088]
---

Runs end to end: cd madhoobing-harness-ui && npm run build && node scripts/editor-check.mjs

## Goal

The user edits project files in the app in the editor they chose (mock A on CodeMirror 6), and sees, reviews and reverts the changes of agents from real git data.

## Ships when

- [ ] The Files tab of the desktop app and of the web mode is the mock A editor, and the old Preview/Edit pane is gone.
- [ ] `scripts/editor-check.mjs` exits 0 in the desktop run and in the web run, as part of `npm run check`.
- [ ] Screenshots of the real app under `.factory/artifacts/editor/` match the mock screenshots in layout and color.

## Parked findings

- In the web mode, the terminal dock throws `ReferenceError: i is not defined` in xterm's `requestMode` when the shell asks for a terminal mode (seen by `scripts/editor-check.mjs` on 2026-11-12). The desktop app does not show it. It is outside the editor; `editor-check.mjs` skips this one error.

- 2026-11-13: the file tree loads once when the Files tab opens. A file that is created later shows only after the project opens again.
- 2026-11-13: the app's global `.split`, `.empty` and `.mini` CSS rules reach into the editor. Two defects came from this. Other editor class names can collide in the same way.
- 2026-11-13: a refusal that goes through the shared toast shows a check mark ("Save or undo your edits in gate.py first.").
- 2026-11-13: a deleted file returns on disk while its tab holds unsaved text: Save writes over it without the "changed on disk" question.
- 2026-11-13: not built from the mock: the Problems / Output panel, and "Run a command" on the empty screen.
- 2026-11-13: pdf rendering is not proved. A headless run paints no pdf.
