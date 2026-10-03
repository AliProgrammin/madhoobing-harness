---
id: B051
title: The Browser tab page fills its panel when the app is zoomed
milestone: M14
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The page in the Browser tab fills its panel at every app zoom level.

## Done when

- [ ] Reproduce first: with the app UI zoomed to 110% (Cmd +), the native preview view is smaller than its panel and leaves a white gap to the right and below, shown in a screenshot `B051-before.png`.
- [ ] At app zoom 80%, 100%, 110% and 125%, the view bounds equal the panel's on-screen rectangle within 1 px, proved by a test and screenshots `B051-after-*.png`.
- [ ] Changing the app zoom while the Browser tab is open moves the view at once, and opening or closing the console or the Lavish bar keeps it fitted.

## Notes

Cause: `BrowserPanel.tsx` sends `getBoundingClientRect()` in CSS pixels, and `preview:show` in `src/main/index.ts` uses them as window pixels. Scale by the window's zoom factor.
