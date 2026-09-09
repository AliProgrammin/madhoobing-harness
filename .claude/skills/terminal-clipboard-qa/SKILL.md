---
name: terminal-clipboard-qa
description: Test image and text paste through the real xterm input in desktop or cloud Harness terminals.
scope: project
learned-from: B024
menu: test terminal clipboard events at xterm's real input boundary
---

# Terminal clipboard QA

Xterm receives paste events on `.xterm-helper-textarea` and stops them from bubbling.
Do not dispatch a paste test on `.term-host`. That test bypasses the real event path.

Listen for image paste in the capture phase on the terminal container. Do not cancel the
event. Xterm must still receive normal text paste. Keep image drop on the terminal container.

For browser proof, write a small PNG to the browser clipboard. Focus the terminal input and
press the platform paste shortcut. Check all results:

- The project saves one image under `.factory/artifacts/pasted`.
- The terminal receives the absolute path once.
- A plain-text clipboard value still appears in the terminal.
- The browser console has no paste error.

The cloud web assets can update without a service restart when server code does not change.
This keeps in-memory login sessions and Herdr child processes active.
