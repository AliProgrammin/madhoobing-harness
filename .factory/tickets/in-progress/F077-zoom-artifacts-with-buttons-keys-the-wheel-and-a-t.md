---
id: F077
title: Zoom artifacts with buttons, keys, the wheel and a trackpad pinch
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

In the app's Artifacts view, the user can zoom each artifact in and out with buttons, Cmd and the + - 0 keys, Ctrl or Cmd with the mouse wheel, and a trackpad pinch, and can drag a zoomed image to move it.

## Done when

- [ ] The artifact viewer has a zoom bar like the Browser tab: zoom out, the percent (a click resets to 100%), zoom in. It uses the steps in `src/shared/zoom.ts`.
- [ ] A trackpad pinch and a Ctrl or Cmd wheel over the artifact zoom the artifact, not the app and not the page scroll. The zoom keeps the point under the pointer in place where the content scrolls.
- [ ] Cmd + = , Cmd + - and Cmd + 0 zoom the artifact while the Artifacts view shows one, and do not change the zoom of the whole app there.
- [ ] Zoom works for each kind the viewer shows: image, video, markdown, code and json, Word, Excel, and HTML designs in their sandboxed frame. A pdf keeps the zoom of Chromium's own pdf viewer.
- [ ] A zoomed image moves with a mouse drag. A double click on the image resets it to fit.
- [ ] The zoom goes back to 100% when the user opens another artifact.
- [ ] The same works in web mode (the browser-hosted Harness).
- [ ] Unit tests for the new pure logic pass, the app `vitest` and the type check exit 0, and a check in the running app (browser-qa) shows each kind zoomed.

## Notes

- Requested by the user on 2026-11-09: "i want ability to zoom in and out in artifacts and use mouse gestures here".
- The Browser tab already has this for previews: `BrowserPanel.tsx` (zoom bar, CSS scale of the frame), `src/preload/preview.ts` (Ctrl wheel and pinch), `wheelStep` in `src/shared/zoom.ts`. Reuse that, do not copy it.
- An HTML design runs in a sandboxed iframe on another origin, so its wheel events do not reach the app. It needs a way to forward a pinch from inside the frame.
